// Extratos das maquininhas: lê o arquivo da Stone ou da InfinitePay (.csv ou .xlsx)
// e devolve só data, valor, taxa, operação e bandeira. Nenhum dado de quem pagou é guardado.
(() => {
  // O .xlsx é um zip: acha cada arquivo pelo índice do fim e descompacta só o que precisa.
  async function abrirZip(buffer) {
    const v = new DataView(buffer), bytes = new Uint8Array(buffer), texto = new TextDecoder();
    let fim = bytes.length - 22;
    while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
    if (fim < 0) throw new Error("não consegui abrir este arquivo .xlsx");
    const partes = new Map();
    for (let n = v.getUint16(fim + 10, true), p = v.getUint32(fim + 16, true); n > 0; n--) {
      const nome = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      partes.set(texto.decode(bytes.subarray(p + 46, p + 46 + nome)),
        { metodo: v.getUint16(p + 10, true), dados: bytes.subarray(inicio, inicio + v.getUint32(p + 20, true)) });
      p += 46 + nome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async nome => {
      const x = partes.get(nome);
      if (!x) return null;
      const fluxo = new Blob([x.dados]).stream();
      return new Response(x.metodo ? fluxo.pipeThrough(new DecompressionStream("deflate-raw")) : fluxo).text();
    };
  }

  async function linhasXlsx(buffer) {
    const ler = await abrirZip(buffer);
    const xml = s => new DOMParser().parseFromString(s, "application/xml");
    const textos = s => [...s.getElementsByTagName("t")].map(t => t.textContent).join("");
    const comuns = await ler("xl/sharedStrings.xml");
    const lista = comuns ? [...xml(comuns).getElementsByTagName("si")].map(textos) : [];
    const folha = await ler("xl/worksheets/sheet1.xml");
    if (!folha) throw new Error("não achei a planilha dentro do arquivo");
    return [...xml(folha).getElementsByTagName("row")].map(row => {
      const linha = [];
      for (const c of row.getElementsByTagName("c")) {
        const letras = (c.getAttribute("r") || "").replace(/\d/g, "");
        const col = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : linha.length;
        const tipo = c.getAttribute("t"), v = c.getElementsByTagName("v")[0]?.textContent ?? "";
        linha[col] = tipo === "s" ? lista[Number(v)] : tipo === "inlineStr" ? textos(c) : v;
      }
      return linha;
    });
  }

  function linhasCsv(texto) {
    const primeira = texto.split("\n", 1)[0];
    const separador = [";", "\t", ","].sort((a, b) => primeira.split(b).length - primeira.split(a).length)[0];
    const linhas = [];
    let linha = [], campo = "", aspas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (aspas) {
        if (c !== '"') campo += c;
        else if (texto[i + 1] === '"') { campo += '"'; i++; }
        else aspas = false;
      } else if (c === '"') aspas = true;
      else if (c === separador) { linha.push(campo); campo = ""; }
      else if (c === "\n") { linha.push(campo); linhas.push(linha); linha = []; campo = ""; }
      else if (c !== "\r") campo += c;
    }
    if (campo || linha.length) linhas.push([...linha, campo]);
    return linhas;
  }

  // "1.234,56" e "46,900000" são escritos à brasileira; número puro do .xlsx já vem com ponto.
  const numero = s => Number(String(s ?? "").includes(",") ? String(s).replace(/\./g, "").replace(",", ".") : s) || 0;
  const centavos = n => Math.round(n * 100) / 100;
  const dia = s => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || "");
    if (!m) throw new Error(`data que não entendi no extrato: ${s}`);
    return `${m[3]}-${m[2]}-${m[1]}`;
  };
  const operacao = s => /^d[eé]bito/i.test(s) ? "Cartão de Débito" : /^cr[eé]dito/i.test(s) ? "Cartão de Crédito"
    : /^pix/i.test(s) ? "Pix na maquininha" : "Link de pagamento";
  const bandeira = s => { const b = String(s || "").toUpperCase(); return b === "PIX" ? "" : b === "AMEX" ? "AMERICANEXPRESS" : b; };

  function interpretar(linhas) {
    const titulos = (linhas[0] || []).map(t => String(t || "").trim());
    const col = nome => titulos.indexOf(nome);
    const resto = linhas.slice(1).filter(l => l.length > 1);
    const saida = [];
    if (col("Taxa Aplicada - Valor(R$)") >= 0) {
      for (const l of resto) {
        const x = nome => l[col(nome)] ?? "";
        if (x("Status") !== "Aprovada") continue;
        const valor = numero(x("Valor (R$)"));
        saida.push({ maquininha: "InfinitePay", data: dia(x("Data e hora")), operacao: operacao(x("Meio - Meio")),
          bandeira: bandeira(x("Meio - Bandeira")), valor, taxa: Math.max(0, centavos(valor - numero(x("Líquido (R$)")))),
          chave: `IP|${x("Data e hora")}|${x("NSU")}` });
      }
    } else if (col("VALOR LÍQUIDO") >= 0) {
      for (const l of resto) {
        const x = nome => l[col(nome)] ?? "";
        if (x("ÚLTIMO STATUS") !== "Aprovada") continue;
        const valor = centavos(numero(x("VALOR BRUTO ATUALIZADO")));
        // No link de pagamento da Stone o extrato não desconta taxa.
        const liquido = x("MEIO DE CAPTURA") === "Link" ? valor : numero(x("VALOR LÍQUIDO"));
        saida.push({ maquininha: "Stone", data: dia(x("DATA DA AUTORIZAÇÃO")), operacao: operacao(x("FORMA DE PAGAMENTO")),
          bandeira: bandeira(x("BANDEIRA")), valor, taxa: Math.max(0, centavos(valor - liquido)),
          chave: `ST|${x("IDENTIFICADOR DA COBRANÇA") || `${x("DATA DA AUTORIZAÇÃO")}|${x("CÓDIGO DE AUTORIZAÇÃO")}|${valor}`}` });
      }
    } else throw new Error("este não parece ser o relatório de vendas da Stone nem da InfinitePay");
    return saida;
  }

  window.lerExtrato = async arquivo => interpretar(/\.xlsx$/i.test(arquivo.name)
    ? await linhasXlsx(await arquivo.arrayBuffer())
    : linhasCsv((await arquivo.text()).replace(/^\uFEFF/, "")));
})();
