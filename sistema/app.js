const app = document.getElementById("app");
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Buscas ignoram maiúscula, acento e cedilha.
const semAcento = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Acha o nome digitado: primeiro igual, depois igual sem acento (só se houver um).
const acharIgual = (lista, texto) => {
  const t = texto.trim().toLowerCase();
  const exato = lista.find(n => n.toLowerCase() === t);
  if (exato) return exato;
  const parecidos = lista.filter(n => semAcento(n) === semAcento(t));
  return parecidos.length === 1 ? parecidos[0] : undefined;
};
// Quantas letras precisam mudar para um nome virar o outro (letras trocadas de lugar contam uma vez).
function distancia(a, b) {
  const m = [...Array(a.length + 1)].map((_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1);
  }
  return m[a.length][b.length];
}
// Clientes com nome parecido: erro de digitação, acento, observação entre parênteses ou sobrenome a mais.
function parecidos(nome, clientes) {
  const limpar = s => semAcento(s).replace(/\([^)]*\)?/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const a = limpar(nome);
  if (a.length < 3) return [];
  const palavras = a.split(" ");
  return clientes.map(c => {
    const b = limpar(c.nome), dele = b.split(" ");
    const d = distancia(a, b);
    const erro = d <= (a.length >= 10 ? 2 : a.length >= 4 ? 1 : 0);
    const contido = Math.min(palavras.length, dele.length) > 1 && (palavras.every(p => dele.includes(p)) || dele.every(p => palavras.includes(p)));
    return erro || contido ? { c, d } : null;
  }).filter(Boolean).sort((x, y) => x.d - y.d).slice(0, 5).map(x => x.c);
}
// Mostra os nomes parecidos e segura o salvamento até a pessoa escolher um ou insistir no nome digitado.
function avisarParecidos(form, nome, rotuloNovo, usar) {
  const area = form.querySelector(".parecidos"), botao = form.querySelector(".principal");
  if (form.dataset.confirmado === nome) return false;
  const lista = parecidos(nome, db.clientes);
  if (!lista.length) return false;
  const rotulo = botao.textContent;
  const limpar = () => { area.innerHTML = ""; botao.textContent = rotulo; delete form.dataset.confirmado; };
  area.innerHTML = `<div class="aviso"><b>Já existe nome parecido. É a mesma pessoa?</b>
    ${lista.map((c, i) => `<button type="button" data-i="${i}">Usar ${esc(c.nome)} · ${esc(c.codigo || "sem código")}</button>`).join("")}
    <small>Se for outra pessoa, toque em "${rotuloNovo}".</small></div>`;
  for (const b of area.querySelectorAll("[data-i]")) b.onclick = () => { limpar(); usar(lista[b.dataset.i]); };
  form.dataset.confirmado = nome;
  botao.textContent = rotuloNovo;
  form.querySelector('[name="cliente"], [name="nome"]').addEventListener("input", limpar, { once: true });
  area.scrollIntoView({ block: "nearest" });
  return true;
}
// Lista de sugestões sob o campo (a do navegador não acha "acai" em "Açaí").
function sugerir(input, opcoes) {
  const caixa = document.createElement("div");
  caixa.className = "sugestoes";
  caixa.hidden = true;
  input.parentElement.append(caixa);
  const mostrar = () => {
    const t = semAcento(input.value.trim());
    const achados = opcoes.filter(o => semAcento(`${o.valor} ${o.extra || ""}`).includes(t)).slice(0, 8);
    caixa.innerHTML = achados.map(o => `<button type="button" tabindex="-1" data-v="${esc(o.valor)}">${esc(o.valor)}${o.extra ? ` <small>${esc(o.extra)}</small>` : ""}</button>`).join("");
    caixa.hidden = !achados.length;
  };
  input.addEventListener("focus", mostrar);
  input.addEventListener("input", e => { if (e.isTrusted) mostrar(); });
  input.addEventListener("blur", () => { caixa.hidden = true; });
  input.addEventListener("keydown", e => { if (e.key === "Escape" && !caixa.hidden) { e.preventDefault(); caixa.hidden = true; } });
  caixa.addEventListener("pointerdown", e => e.preventDefault()); // mantém o foco no campo ao rolar ou tocar
  caixa.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    e.preventDefault();
    input.value = b.dataset.v;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    caixa.hidden = true;
  });
}
// O olhinho do topo esconde os valores nas páginas. Nas janelas de cadastro eles aparecem,
// senão não dá para conferir o que se está lançando.
let ocultarValores = localStorage.getItem("ocultarValores") === "1";
const reais = n => ocultarValores && !document.querySelector("dialog[open]") ? "R$ ••••"
  : (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const OLHO = fechado => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${fechado ? '<path d="M4 4l16 16"/>' : ""}</svg>`;
const dataBR = d => d.split("-").reverse().join("/");
const hoje = () => new Date().toLocaleDateString("sv-SE");
const soma = (lista, f) => lista.reduce((t, x) => t + Number(f(x) || 0), 0);
const totalProdutos = v => soma(v.itens, i => i.valor_total);
// Entrega paga pelo cliente soma no total da venda; paga pela empresa diminui.
// Venda antiga não diz quem pagou (frete_por vazio): fica como sempre foi.
const ajusteEntrega = (por, valor) => por === "cliente" ? Number(valor || 0) : por === "empresa" ? -Number(valor || 0) : 0;
const totalVenda = v => totalProdutos(v) + ajusteEntrega(v.frete_por, v.frete);
const TIPOS_ENTREGA = ["99", "Uber", "Particular"];
// Formas que sempre aparecem na venda. Outras podem ser criadas em Ajustes.
const FORMAS_FIXAS = ["Pix", "Pix na maquininha", "Dinheiro", "Cartão de Débito", "Cartão de Crédito", "Boleto", "Cortesia"];
const todasFormas = () => [...new Set([...FORMAS_FIXAS, ...db.taxas.map(t => t.forma)])];
// Formas que passam por uma maquininha. A chave é o que fica gravado junto da taxa: a Stone usa o vazio.
const MAQUININHAS = { "": "Stone", InfinitePay: "InfinitePay", Link: "Link de pagamento Stone" };
const naMaquininha = forma => forma.startsWith("Cartão") || forma === "Pix na maquininha";
const chaveMaquininha = nome => nome === "InfinitePay" || nome === "Link" ? nome : "";
const numero = s => Number(String(s).replace(",", ".")) || 0;
const chaveProduto = p => [p.nome, p.tamanho, p.tipo].filter(Boolean).join(" · ");

let db = null;
const filtro = { anoVenda: Number(hoje().slice(0, 4)), mesVenda: Number(hoje().slice(5, 7)), ano: Number(hoje().slice(0, 4)), mes: Number(hoje().slice(5, 7)), busca: "", buscaCliente: "", buscaProduto: "" };

function avisar(texto) {
  document.getElementById("toast")?.remove();
  const t = Object.assign(document.createElement("div"), { id: "toast", textContent: texto });
  t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

// Janela de cadastro. `aoSalvar` grava; se der erro, a janela fica aberta com a mensagem.
function abrirJanela(titulo, corpo, aoSalvar, rotulo = "Salvar") {
  const janela = document.createElement("dialog");
  janela.innerHTML = `<form class="form">
    <div class="cabeca"><h2>${esc(titulo)}</h2><button type="button" class="leve fechar" aria-label="Fechar">✕</button></div>
    ${corpo}
    <p role="alert" class="atraso"></p>
    <div class="rodape"><button type="button" class="fechar">Cancelar</button><button class="principal">${rotulo}</button></div></form>`;
  document.body.append(janela);
  const form = janela.querySelector("form");
  const fechar = () => { janela.close(); janela.remove(); };
  for (const b of janela.querySelectorAll(".fechar")) b.onclick = fechar;
  janela.onclose = () => janela.remove();
  form.onsubmit = async e => {
    e.preventDefault();
    const botao = form.querySelector(".principal");
    botao.disabled = true;
    let depois;
    try { depois = await aoSalvar(form); }
    catch (erro) { botao.disabled = false; form.querySelector("[role=alert]").textContent = `Não salvou: ${erro.message}`; return; }
    fechar();
    try { db = await Dados.carregar(); if (typeof depois === "function") depois(); desenhar(); }
    catch (erro) { avisar(`Salvou, mas não atualizou a tela. Recarregue a página. ${erro.message}`); }
  };
  janela.showModal();
  return form;
}
const campo = (rotulo, nome, valor = "", extra = "") => `<label>${rotulo}<input name="${nome}" value="${esc(valor)}" ${extra}></label>`;
const dados = form => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]));
const confirmar = (titulo, texto, rotulo, acao) => abrirJanela(titulo, `<p>${esc(texto)}</p>`, acao, rotulo);

function telaLogin(erro = "") {
  app.innerHTML = `<div class="login"><form>
    <img src="logo.jpg" alt="APS, Alimentos do Pará ao Sul"><h1>Entrar</h1>
    <label>E-mail<input name="email" type="email" autocomplete="username" required></label>
    <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
    <button class="principal">Entrar</button><p role="alert">${esc(erro)}</p></form></div>`;
  app.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    try { await Dados.entrar(f.email.value, f.senha.value); await iniciar(); }
    catch (erro) { telaLogin(/invalid login/i.test(erro.message) ? "E-mail ou senha não conferem." : `Não foi possível entrar: ${erro.message}`); }
  };
}

const PAGINAS = { painel: "Faturamento", vendas: "Vendas", contas: "Contas", caixa: "Caixa", metas: "Metas", prospeccao: "Prospecção", clientes: "Clientes", produtos: "Produtos", producao: "Estoque", ajustes: "Ajustes" };

function desenhar() {
  aplicarFichas();
  const paginas = Object.entries(PAGINAS);
  const pagina = paginas.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : "painel";
  app.innerHTML = `<header><img src="logo.jpg" alt=""><b>APS</b>
    <nav>${paginas.map(([k, n]) => `<a href="#${k}" class="${k === pagina ? "ativo" : ""}">${n}</a>`).join("")}</nav>
    <button type="button" id="olho" aria-pressed="${ocultarValores}" aria-label="${ocultarValores ? "Mostrar valores" : "Ocultar valores"}" title="${ocultarValores ? "Mostrar valores" : "Ocultar valores"}">${OLHO(ocultarValores)}</button>
    ${Dados.demo ? "" : `<button id="sair">Sair</button>`}</header><main></main>`;
  app.querySelector("#olho").onclick = () => {
    ocultarValores = !ocultarValores;
    localStorage.setItem("ocultarValores", ocultarValores ? "1" : "0");
    desenhar();
  };
  const sair = app.querySelector("#sair");
  if (sair) sair.onclick = async () => { await Dados.sair(); db = null; telaLogin(); };
  const main = app.querySelector("main");
  ({ painel, vendas: listaVendas, contas: listaContas, caixa: telaCaixa, metas: telaMetas, prospeccao: telaProspeccao, clientes: listaClientes, produtos: listaProdutos, producao: telaProducao, ajustes: telaAjustes })[pagina](main);
  if (Dados.demo) main.insertAdjacentHTML("afterbegin", `<p class="aviso">Modo demonstração: dados da planilha, neste computador. Nada é gravado.</p>`);
}

/* ---------- painel ---------- */
function ranking(vendasOuItens, nome, valor, limite = 6, formato = reais) {
  const t = new Map();
  for (const x of vendasOuItens) t.set(nome(x), (t.get(nome(x)) || 0) + Number(valor(x) || 0));
  const lista = [...t].sort((a, b) => b[1] - a[1]).slice(0, limite);
  const maior = lista[0]?.[1] || 1;
  return lista.map(([n, v]) => `<div class="barra"><span title="${esc(n)}">${esc(n)}</span><span>${formato(v)}</span>
    <div><i style="width:${Math.max(0, v / maior * 100)}%"></i></div></div>`).join("") || "<p>Sem vendas no período.</p>";
}

// Gráfico de linha: uma linha por ano, para comparar a sazonalidade mês a mês.
const CORES_ANO = ["#2F78A8", "#B8862F", "#9A2F58"];
const corDoAno = a => CORES_ANO[(a - 2024) % 3];

function graficoAnos(caixa, series, formato, curto) {
  const area = caixa.querySelector(".linhas"), dica = caixa.querySelector(".dica");
  const desenharLinhas = () => {
    const w = area.clientWidth, h = 230, esq = 48, dir = 10, topo = 10, base = 24;
    if (!w) return;
    const bruto = Math.max(1, ...series.flatMap(s => s.valores.filter(v => v !== null))) / 4;
    const casa = 10 ** Math.floor(Math.log10(bruto));
    const passo = [1, 2, 2.5, 5, 10].find(m => m * casa >= bruto) * casa;
    const x = i => esq + i * (w - esq - dir) / 11, y = v => topo + (1 - v / (passo * 4)) * (h - topo - base);
    const grade = [0, 1, 2, 3, 4].map(k => `<line x1="${esq}" x2="${w - dir}" y1="${y(k * passo)}" y2="${y(k * passo)}" class="grade-linha"/>
      <text x="${esq - 6}" y="${y(k * passo) + 4}" text-anchor="end">${curto(k * passo)}</text>`).join("");
    const meses = MESES.map((n, i) => w < 420 && i % 2 ? "" : `<text x="${x(i)}" y="${h - 6}" text-anchor="middle">${n}</text>`).join("");
    const linhas = series.map(s => {
      const pontos = s.valores.map((v, i) => v === null ? null : [x(i), y(v)]).filter(Boolean);
      return `<polyline points="${pontos.join(" ")}" fill="none" stroke="${s.cor}" stroke-width="2" stroke-linejoin="round"/>
        ${pontos.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="4" fill="${s.cor}" stroke="#fff" stroke-width="2"/>`).join("")}`;
    }).join("");
    const toques = MESES.map((n, i) => `<rect x="${x(i) - (w - esq - dir) / 22}" y="${topo}" width="${(w - esq - dir) / 11}" height="${h - topo - base}" tabindex="0"
      data-dica="${n}: ${series.map(s => `${s.ano} ${s.valores[i] === null ? "—" : formato(s.valores[i])}`).join(" · ")}"/>`).join("");
    area.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Evolução mês a mês por ano">${grade}${meses}${toques}<g pointer-events="none">${linhas}</g></svg>`;
    for (const r of area.querySelectorAll("rect"))
      r.onmouseenter = r.onfocus = r.onclick = () => { dica.textContent = r.dataset.dica; };
  };
  new ResizeObserver(desenharLinhas).observe(area);
  desenharLinhas();
}

const cartaoAnos = (id, titulo, series, formato) => `<div class="cartao" id="${id}" style="margin-bottom:12px"><h2>${titulo}</h2>
  <div class="legenda">${series.map(s => `<span><i style="background:${s.cor}"></i>${s.ano}</span>`).join("")}</div>
  <div class="linhas"></div>
  <p class="dica" aria-live="polite">Toque em um mês para ver os valores.</p>
  <details><summary>Ver em tabela</summary><table><tr><th>Mês</th>${series.map(s => `<th class="n">${s.ano}</th>`).join("")}</tr>
    ${MESES.map((n, i) => `<tr><td>${n}</td>${series.map(s => `<td class="n">${s.valores[i] === null ? "—" : formato(s.valores[i])}</td>`).join("")}</tr>`).join("")}</table></details></div>`;

// Nomes que ele usa quando não sabe quem é o cliente: ficam fora da conta de novos e retornos.
const semNome = nome => ["sem identificacao", "cliente", "cliente na loja"].includes(semAcento(nome).trim());
// Novo e retorno vão pelo código do cliente; o genérico APS00000 (e cadastro sem código) não entra.
function temCodigoProprio() {
  const codigos = new Map(db.clientes.map(c => [c.id, c.codigo]));
  return id => Boolean(codigos.get(id)) && codigos.get(id) !== "APS00000";
}
// Dias em que cada cliente comprou (duas vendas no mesmo dia contam como uma vinda).
function vindasPorCliente(ignorar) {
  const dias = new Map(), identificado = temCodigoProprio();
  for (const v of db.vendas) if (!v.cancelada && v.id !== ignorar && identificado(v.cliente_id))
    dias.set(v.cliente_id, (dias.get(v.cliente_id) || new Set()).add(v.data));
  return new Map([...dias].map(([id, d]) => [id, [...d].sort()]));
}
// Uma venda é tudo o que o cliente levou no mesmo dia. Sem nome não dá para juntar: cada lançamento conta uma.
const contarVendas = lista => new Set(lista.map(v => semNome(v.cliente_nome) ? `s${v.id}` : `${v.cliente_id}|${v.data}`)).size;
const contarItens = lista => soma(lista.flatMap(v => v.itens), i => i.quantidade);
const vezes = n => `${n} ${n === 1 ? "vez" : "vezes"}`;
// Ex.: "Voltou 4 vezes · a cada 20 dias" (média entre as vindas). Uma vinda só: "Comprou uma vez".
function resumoRetorno(d) {
  if (!d?.length) return "";
  if (d.length === 1) return "Comprou uma vez";
  const media = Math.round((new Date(d.at(-1)) - new Date(d[0])) / 864e5 / (d.length - 1));
  return `Voltou ${vezes(d.length - 1)} · a cada ${media} ${media === 1 ? "dia" : "dias"}`;
}

// Preço de costume de uma unidade: o meio das últimas vendas de 1 unidade; sem elas, o do cadastro.
function precoDeCostume(item) {
  const igual = i => i.produto_nome === item.produto && (i.tipo || "") === item.tipo && (i.tamanho || "") === item.tamanho;
  const precos = db.vendas.filter(v => !v.cancelada).sort((a, b) => b.data.localeCompare(a.data))
    .flatMap(v => v.itens.filter(i => Number(i.quantidade) === 1 && Number(i.valor_unitario) > 0 && igual(i)))
    .slice(0, 15).map(i => Number(i.valor_unitario)).sort((a, b) => a - b);
  if (precos.length) return precos[Math.floor(precos.length / 2)];
  return Number(db.produtos.find(p => p.nome === item.produto && (p.tipo || "") === item.tipo && (p.tamanho || "") === item.tamanho)?.preco) || 0;
}

// Quanto se gasta com entrega, para avaliar se compensa contratar um entregador.
function cartaoEntregas(validas, ano, mes) {
  const lista = validas.filter(v => v.data.startsWith(`${ano}-`) && Number(v.frete) > 0);
  if (!lista.length) return `<div class="cartao" style="margin-bottom:12px"><h2>Entregas em ${ano}</h2><p class="sub">Nenhuma entrega lançada.</p></div>`;
  const tipo = v => v.entrega_tipo || "Não informado";
  const tipos = [...TIPOS_ENTREGA, "Não informado"].filter(t => lista.some(v => tipo(v) === t));
  const meses = MESES.map((n, k) => lista.filter(v => Number(v.data.slice(5, 7)) === k + 1));
  const valor = l => soma(l, v => v.frete);
  const maximo = Math.max(1, ...meses.map(valor));
  const com = meses.filter(l => l.length).length;
  const doMes = meses[mes - 1], pagoPor = quem => valor(doMes.filter(v => v.frete_por === quem));
  const detalhe = l => tipos.map(t => [t, l.filter(v => tipo(v) === t)]).filter(([, x]) => x.length).map(([t, x]) => `${t}: ${x.length} (${reais(valor(x))})`).join(", ");
  return `<div class="cartao" style="margin-bottom:12px"><h2>Entregas em ${ano}</h2>
    <p class="sub">Média de <b>${reais(valor(lista) / com)}</b> por mês e <b>${reais(valor(lista) / lista.length)}</b> por entrega.</p>
    <p class="sub">Em ${MESES[mes - 1]}: ${doMes.length} entrega(s), ${reais(valor(doMes))}. Pago pelos clientes: ${reais(pagoPor("cliente"))}. Pago pela empresa: ${reais(pagoPor("empresa"))}.${valor(doMes.filter(v => !v.frete_por)) ? ` Sem informação de quem pagou: ${reais(valor(doMes.filter(v => !v.frete_por)))}.` : ""}</p>
    <div class="colunas">${MESES.map((n, k) => `<div class="mes" tabindex="0" data-dica="${n}: ${meses[k].length} entrega(s), ${reais(valor(meses[k]))}${meses[k].length ? `. ${detalhe(meses[k])}` : ""}">
      <span style="background:var(--serie1);height:${valor(meses[k]) / maximo * 100}%"></span></div>`).join("")}</div>
    <div class="rotulos">${MESES.map(n => `<span>${n}</span>`).join("")}</div>
    <p class="dica" aria-live="polite">Toque em um mês para ver as entregas.</p>
    <div class="rolagem"><table><tr><th>Quem entregou</th><th class="n">Entregas</th><th class="n">Valor no ano</th><th class="n">Média</th></tr>
      ${tipos.map(t => { const x = lista.filter(v => tipo(v) === t); return `<tr><td>${t}</td><td class="n">${x.length}</td><td class="n">${reais(valor(x))}</td><td class="n">${reais(valor(x) / x.length)}</td></tr>`; }).join("")}</table></div>
  </div>`;
}

function painel(main) {
  const validas = db.vendas.filter(v => !v.cancelada);
  if (!validas.length && !Dados.demo) return telaImportar(main);
  const { ano, mes } = filtro;
  const anos = [...new Set([...validas.map(v => Number(v.data.slice(0, 4))), ano])].sort();
  const doAno = a => validas.filter(v => v.data.startsWith(`${a}-`));
  const porMes = a => { const m = Array(12).fill(0); for (const v of doAno(a)) m[v.data.slice(5, 7) - 1] += totalVenda(v); return m; };
  const atual = porMes(ano), antes = porMes(ano - 1);
  const mm = String(mes).padStart(2, "0");
  // No período em curso, compara com os mesmos dias do ano anterior.
  const corte = `${ano}-${mm}` === hoje().slice(0, 7) ? hoje().slice(8) : "31";
  const doMes = a => doAno(a).filter(v => v.data.slice(5, 7) === mm && v.data.slice(8) <= corte);
  const vm = doMes(ano), vmAntes = doMes(ano - 1);
  const limite = ano === Number(hoje().slice(0, 4)) ? hoje().slice(5) : "12-31";
  const acumulado = a => soma(doAno(a).filter(v => v.data.slice(5) <= limite), totalVenda);
  const variacao = (a, b) => b ? `${a >= b ? "▲" : "▼"} ${Math.abs((a / b - 1) * 100).toFixed(0)}% vs. mesmo período de ${ano - 1}` : `sem vendas em ${ano - 1}`;
  const fatMes = soma(vm, totalVenda);
  const vendasMes = contarVendas(vm);
  const resumoMeses = MESES.map((n, k) => {
    const lista = doAno(ano).filter(v => Number(v.data.slice(5, 7)) === k + 1);
    return { mes: n, lista };
  }).filter(x => x.lista.length).concat({ mes: "Ano", lista: doAno(ano) }).map(({ mes: n, lista }) => {
    const total = soma(lista, totalVenda), vendas = contarVendas(lista);
    return `<tr${n === "Ano" ? ' class="fecho"' : ""}><td>${n}</td><td class="n">${vendas.toLocaleString("pt-BR")}</td><td class="n">${contarItens(lista).toLocaleString("pt-BR")}</td><td class="n">${reais(vendas ? total / vendas : 0)}</td><td class="n">${reais(total)}</td></tr>`;
  }).join("");
  const maximo = Math.max(1, ...atual, ...antes);
  // Evolução dos três últimos anos; meses que ainda não chegaram ficam sem ponto.
  const agora = hoje().slice(0, 7);
  const evolucao = valor => [...new Set(validas.map(v => Number(v.data.slice(0, 4))))].sort().slice(-3).map(a => {
    const m = Array(12).fill(0);
    for (const v of doAno(a)) m[v.data.slice(5, 7) - 1] += valor(v);
    return { ano: a, cor: corDoAno(a), valores: m.map((v, i) => `${a}-${String(i + 1).padStart(2, "0")}` > agora ? null : v) };
  });
  const emReais = evolucao(totalVenda), emUnidades = evolucao(v => soma(v.itens, i => i.quantidade));
  const unidades = n => `${n.toLocaleString("pt-BR")} un.`;
  // Novo: primeira compra da vida foi neste mês. Retorno: já tinha comprado antes do mês.
  const vindas = vindasPorCliente(), inicio = `${ano}-${mm}-01`;
  const identificado = temCodigoProprio();
  const noMes = [...new Set(vm.filter(v => identificado(v.cliente_id)).map(v => v.cliente_id))];
  const retornaram = noMes.filter(id => vindas.get(id)[0] < inicio).length, novos = noMes.length - retornaram;
  const anonimas = contarVendas(vm.filter(v => !identificado(v.cliente_id)));
  const parte = n => noMes.length ? Math.round(n / noMes.length * 100) : 0;
  const nomeDe = new Map(db.clientes.map(c => [c.id, c.nome]));
  const voltas = [...vindas].map(([id, d]) => ({ nome: nomeDe.get(id), n: d.slice(1).filter(x => x.startsWith(`${ano}-`)).length })).filter(x => x.n);

  main.innerHTML = `<div class="topo"><h1>Faturamento</h1><div class="filtros">
      <select id="mes" aria-label="Mês">${MESES.map((n, i) => `<option value="${i + 1}" ${i + 1 === mes ? "selected" : ""}>${n}</option>`).join("")}</select>
      <select id="ano" aria-label="Ano">${anos.map(a => `<option ${a === ano ? "selected" : ""}>${a}</option>`).join("")}</select>
      <button class="principal" id="nova">+ Nova venda</button></div></div>
    <div class="grade kpis">
      <div class="cartao"><small>Faturamento do mês</small><strong>${reais(fatMes)}</strong><em>${variacao(fatMes, soma(vmAntes, totalVenda))}</em></div>
      <div class="cartao"><small>Faturamento no ano</small><strong>${reais(acumulado(ano))}</strong><em>${variacao(acumulado(ano), acumulado(ano - 1))}</em></div>
      <div class="cartao"><small>Itens vendidos no mês</small><strong>${contarItens(vm).toLocaleString("pt-BR")}</strong><em>${variacao(contarItens(vm), contarItens(vmAntes))}</em></div>
      <div class="cartao"><small>Vendas no mês</small><strong>${vendasMes}</strong><em>${variacao(vendasMes, contarVendas(vmAntes))}</em></div>
      <div class="cartao"><small>Ticket médio no mês</small><strong>${reais(vendasMes ? fatMes / vendasMes : 0)}</strong><em>por venda</em></div>
    </div>
    <div class="cartao clientes-mes">
      <div class="titulo"><h2>Clientes do mês</h2><strong>${noMes.length}</strong></div>
      <div class="divisao">
        <div class="trilho" aria-hidden="true">${retornaram ? `<span style="background:var(--serie1);flex:${retornaram}"></span>` : ""}${novos ? `<span style="background:var(--serie2);flex:${novos}"></span>` : ""}</div>
        <p><span><i style="background:var(--serie1)"></i><b>${retornaram}</b> voltaram (${parte(retornaram)}%)</span>
          <span><i style="background:var(--serie2)"></i><b>${novos}</b> novos (${parte(novos)}%)</span>
          ${anonimas ? `<em>${anonimas} venda(s) com código APS00000 ficam fora</em>` : ""}</p>
      </div>
    </div>
    <div class="cartao" style="margin-bottom:12px"><h2>Faturamento por mês</h2>
      <div class="legenda"><span><i style="background:var(--serie2)"></i>${ano - 1}</span><span><i style="background:var(--serie1)"></i>${ano}</span></div>
      <div class="colunas">${MESES.map((n, i) => `<div class="mes" tabindex="0" data-dica="${n}: ${reais(antes[i])} em ${ano - 1} · ${reais(atual[i])} em ${ano}">
        <span style="background:var(--serie2);height:${Math.max(0, antes[i] / maximo * 100)}%"></span>
        <span style="background:var(--serie1);height:${Math.max(0, atual[i] / maximo * 100)}%"></span></div>`).join("")}</div>
      <div class="rotulos">${MESES.map(n => `<span>${n}</span>`).join("")}</div>
      <p class="dica" aria-live="polite">Toque em um mês para ver os valores.</p>
      <details><summary>Ver em tabela</summary><table><tr><th>Mês</th><th class="n">${ano - 1}</th><th class="n">${ano}</th></tr>
        ${MESES.map((n, i) => `<tr><td>${n}</td><td class="n">${reais(antes[i])}</td><td class="n">${reais(atual[i])}</td></tr>`).join("")}</table></details>
    </div>
    <div class="cartao rolagem" style="margin-bottom:12px"><h2>Resumo mês a mês de ${ano}</h2><p class="sub">Uma venda é tudo o que o cliente levou no mesmo dia.</p>
      <table class="por-mes"><thead><tr><th>Mês</th><th class="n">Vendas</th><th class="n">Itens</th><th class="n">Ticket médio</th><th class="n">Faturamento</th></tr></thead><tbody>${resumoMeses}</tbody></table></div>
    <div class="grade rankings">
      <div class="cartao"><h2>Top 10 produtos que mais venderam</h2><p class="sub">Em valor vendido, em ${ano}</p>${ranking(doAno(ano).flatMap(v => v.itens), i => [i.produto_nome, i.tamanho].filter(Boolean).join(" · "), i => i.valor_total, 10)}</div>
      <div class="cartao"><h2>Top 10 produtos que mais saíram</h2><p class="sub">Em quantidade de unidades, em ${ano}</p>${ranking(doAno(ano).flatMap(v => v.itens), i => [i.produto_nome, i.tamanho].filter(Boolean).join(" · "), i => i.quantidade, 10, n => `${n.toLocaleString("pt-BR")} un.`)}</div>
      <div class="cartao"><h2>Top 10 clientes que mais compraram</h2><p class="sub">Em valor comprado, em ${ano}</p>${ranking(doAno(ano).filter(v => !semNome(v.cliente_nome)), v => v.cliente_nome, totalVenda, 10)}</div>
      <div class="cartao"><h2>Top 10 clientes que mais voltaram</h2><p class="sub">Quantas vezes voltaram em ${ano}</p>${ranking(voltas, x => x.nome, x => x.n, 10, vezes)}</div>
      <div class="cartao"><h2>Como os clientes mais pagaram</h2><p class="sub">Em valor, em ${ano}</p>${ranking(doAno(ano), v => v.forma_pagamento || "Não informado", totalVenda)}</div>
    </div>
    ${cartaoEntregas(validas, ano, mes)}
    ${cartaoAnos("anos-reais", "Vendas ano a ano, em reais", emReais, reais)}
    ${cartaoAnos("anos-unidades", "Vendas ano a ano, em unidades de produto", emUnidades, unidades)}`;
  graficoAnos(main.querySelector("#anos-reais"), emReais, reais, n => n >= 1000 ? `${(n / 1000).toLocaleString("pt-BR")} mil` : n.toLocaleString("pt-BR"));
  graficoAnos(main.querySelector("#anos-unidades"), emUnidades, unidades, n => n.toLocaleString("pt-BR"));

  main.querySelector("#mes").onchange = e => { filtro.mes = Number(e.target.value); desenhar(); };
  main.querySelector("#ano").onchange = e => { filtro.ano = Number(e.target.value); desenhar(); };
  main.querySelector("#nova").onclick = () => formVenda();
  for (const m of main.querySelectorAll(".mes"))
    m.onmouseenter = m.onfocus = m.onclick = () => { m.closest(".cartao").querySelector(".dica").textContent = m.dataset.dica; };
}

function telaImportar(main) {
  main.innerHTML = `<div class="cartao form"><h2>Trazer o histórico da planilha</h2>
    <p>Escolha o arquivo <b>importacao.json</b>. Repetir a importação não duplica vendas.</p>
    <input type="file" accept=".json" aria-label="Arquivo de importação"><p role="status"></p></div>`;
  const status = main.querySelector("[role=status]");
  main.querySelector("input").onchange = async e => {
    try {
      const arquivo = JSON.parse(await e.target.files[0].text());
      await Dados.importar(arquivo, (n, t) => { status.textContent = `Importando ${n} de ${t} vendas…`; });
      db = await Dados.carregar();
      desenhar();
      avisar("Histórico importado.");
    } catch (erro) { status.textContent = `Não deu certo: ${erro.message}`; }
  };
}

/* ---------- nova venda ---------- */
function formVenda(origem) {
  const produtos = db.produtos.filter(p => p.ativo);
  // Os mais vendidos aparecem primeiro, tanto os produtos quanto os tamanhos.
  const saidas = new Map(), porNome = new Map();
  for (const v of db.vendas) if (!v.cancelada) for (const i of v.itens)
    for (const k of [i.produto_nome, chaveProduto({ nome: i.produto_nome, tamanho: i.tamanho, tipo: i.tipo })]) saidas.set(k, (saidas.get(k) || 0) + 1);
  const vendeu = k => saidas.get(k) || 0;
  for (const p of [...produtos].sort((a, b) => vendeu(chaveProduto(b)) - vendeu(chaveProduto(a)) || chaveProduto(a).localeCompare(chaveProduto(b))))
    porNome.set(p.nome, [...(porNome.get(p.nome) || []), p]);
  const nomes = [...porNome.keys()].sort((a, b) => vendeu(b) - vendeu(a) || a.localeCompare(b));
  const acharNome = texto => acharIgual(nomes, texto);
  const formas = todasFormas();
  // Só pergunta a maquininha depois que o banco estiver preparado para guardá-la.
  const comMaquininhas = Boolean(db.extrato);
  let maquininha = origem?.maquininha || "";
  const chave = () => chaveMaquininha(maquininha);
  const taxasDa = forma => db.taxas.filter(t => t.forma === forma && (!naMaquininha(forma) || (t.maquininha || "") === chave()));
  // Bandeira ativa é a que tem taxa cadastrada para aquela forma. A venda antiga mantém a dela.
  const ativas = forma => {
    // Junta as bandeiras de todas as maquininhas: a bandeira é escolhida antes da maquininha.
    const lista = [...new Set(db.taxas.filter(t => t.forma === forma && t.bandeira).map(t => t.bandeira))];
    if (origem?.bandeira && origem.forma_pagamento === forma && !lista.includes(origem.bandeira)) lista.push(origem.bandeira);
    return lista.sort((a, b) => (BANDEIRAS.indexOf(a) + 1 || 99) - (BANDEIRAS.indexOf(b) + 1 || 99));
  };
  const opcoes = (lista, atual) => lista.map(x => `<option ${x === atual ? "selected" : ""}>${esc(x)}</option>`).join("");

  const corpo = `
      <div class="atalhos">
        <button type="button" id="sem-nome">Sem nome</button>
        <button type="button" id="cliente-na-venda">+ Cadastrar cliente novo</button>
      </div>
      <div class="duas">
        <div><label>Cliente (nome ou código)<input name="cliente" required autocomplete="off" value="${esc(origem?.cliente_nome)}"></label>
          <small id="retorno" aria-live="polite"></small>
          </div>
        <label>Data<input name="data" type="date" required value="${origem?.data || hoje()}"></label>
      </div>
      <div class="parecidos" aria-live="polite"></div>
      <label>Observação<input name="observacao" autocomplete="off" value="${esc(origem?.observacao)}"></label>
      <div id="itens" class="form"></div>
      <div class="preco-alto" aria-live="polite"></div>
      <div><button type="button" id="mais">+ Outro produto</button></div>
      <div class="entrega">
        <span class="rotulo">Tem taxa de entrega?</span>
        <div class="tamanhos escolha" role="group" aria-label="Tem taxa de entrega"><button type="button" data-tem="nao">Não</button><button type="button" data-tem="sim">Sim</button></div>
        <div class="passo-por">
          <span class="rotulo">Quem paga?</span>
          <div class="tamanhos escolha" role="group" aria-label="Quem paga a entrega"><button type="button" data-por="cliente">Cliente</button><button type="button" data-por="empresa">Empresa</button></div>
        </div>
        <div class="passo-tipo">
          <span class="rotulo">Quem entrega?</span>
          <div class="tamanhos escolha" role="group" aria-label="Quem entrega">${TIPOS_ENTREGA.map(t => `<button type="button" data-entrega="${t}">${t}</button>`).join("")}</div>
          <label>Valor da entrega<input name="frete" inputmode="decimal" value="${origem?.frete || ""}"></label>
        </div>
      </div>
      <div class="duas pagamento">
        <label>Pagamento<select name="forma">${opcoes(formas, origem?.forma_pagamento || "Pix")}</select></label>
        <label>Bandeira<select name="bandeira"><option value="">Escolha</option>${opcoes(ativas(origem?.forma_pagamento || "Pix"), origem?.bandeira)}</select><small>Outra bandeira? Cadastre a taxa em Ajustes.</small></label>
      </div>
      <div class="qual-maquininha">
        <span class="rotulo">Qual maquininha?</span>
        <div class="tamanhos escolha" role="group" aria-label="Qual maquininha">${Object.entries({ Stone: "Stone", InfinitePay: "InfinitePay", Link: "Link de pagamento Stone" }).map(([k, n]) => `<button type="button" data-maquininha="${k}">${n}</button>`).join("")}</div>
      </div>
      <div class="total"><span id="taxa"></span><strong id="total" aria-live="polite"></strong></div>`;

  const form = abrirJanela(origem ? "Corrigir venda" : "Nova venda", corpo, async form => {
    const semTamanho = [...form.querySelectorAll("#itens .item")].find(l => !l.dataset.escolhido && acharNome(l.querySelector("input").value));
    if (semTamanho) throw new Error(`escolha o tamanho de ${semTamanho.querySelector("input").value}`);
    // Nome novo parecido com um já cadastrado: pergunta antes de criar outro cliente.
    // "Cliente" não é nome: vai para "Sem Identificação". "André" fica, pode ser um André de verdade.
    if (semNome(form.cliente.value)) form.cliente.value = "Sem Identificação";
    const digitado = form.cliente.value.trim();
    const cadastrado = acharIgual(db.clientes.map(x => x.nome), digitado);
    if (cadastrado) form.cliente.value = cadastrado;
    else if (!db.clientes.some(x => x.codigo && x.codigo.toLowerCase() === digitado.toLowerCase())
      && avisarParecidos(form, digitado, "Salvar como cliente novo", c => { form.cliente.value = c.nome; })) throw new Error("confira o nome do cliente");
    const lista = lerItens();
    const frete = numero(form.frete.value);
    const semTrocar = origem && form.forma.value === origem.forma_pagamento;
    if (form.forma.value.startsWith("Cartão") && !form.bandeira.value && !semTrocar) throw new Error("escolha a bandeira do cartão");
    if (comMaquininhas && naMaquininha(form.forma.value) && !maquininha && !semTrocar) throw new Error("marque qual maquininha");
    // Corrigindo venda antiga com frete sem tipo, dá para salvar sem mexer na entrega.
    const antiga = Boolean(origem) && !origem.frete_por && Number(origem.frete) > 0 && entrega.tem === null;
    const falta = antiga || entrega.tem === false ? "" : entrega.tem === null ? "marque se tem taxa de entrega"
      : !entrega.por ? "marque quem paga a entrega: cliente ou empresa"
      : !entrega.tipo ? "marque quem entrega: 99, Uber ou Particular"
      : !(frete > 0) ? "preencha o valor da entrega" : "";
    if (falta) {
      form.querySelector(".entrega").scrollIntoView({ block: "center" });
      throw new Error(falta);
    }
    // Preço digitado muito acima do costume, com mais de uma unidade: quase sempre é o total no lugar do preço.
    const altos = lista.map((item, n) => ({ ...item, n, costume: precoDeCostume(item) }))
      .filter(i => i.quantidade >= 2 && i.costume && i.unitario >= i.costume * 1.5);
    const chave = altos.map(i => `${i.n}|${i.quantidade}|${i.unitario}`).join();
    if (altos.length && form.dataset.precoOk !== chave) {
      avisarPreco(form, altos);
      form.dataset.precoOk = chave;
      throw new Error("confira o preço");
    }
    const data = form.data.value;
    await Dados.salvarVenda({
      data, cliente: form.cliente.value.trim(), forma: form.forma.value, observacao: form.observacao.value.trim() || null,
      bandeira: form.forma.value.startsWith("Cartão") || semTrocar ? form.bandeira.value || null : null, frete: entrega.tem || antiga ? frete : 0,
      entrega_tipo: entrega.tem ? entrega.tipo : antiga ? origem.entrega_tipo || null : null, frete_por: entrega.tem ? entrega.por : null,
      taxa_valor: Math.round(cobrado(lista) * taxa() * 100) / 100, itens: lista,
      ...(comMaquininhas ? { maquininha: naMaquininha(form.forma.value) ? maquininha || null : null } : {}),
    });
    if (origem) await Dados.cancelarVenda(origem.id);
    return () => {
      // Mostra o período da venda salva, para ela não sumir atrás do filtro.
      filtro.anoVenda = Number(data.slice(0, 4));
      filtro.mesVenda = Number(data.slice(5, 7));
      if (filtro.de && (data < filtro.de || data > filtro.ate)) filtro.de = filtro.ate = data;
      location.hash = "vendas";
      avisar("Venda salva.");
    };
  }, "Salvar venda");
  const main = form;
  const itens = main.querySelector("#itens");
  const limparPreco = () => {
    main.querySelector(".preco-alto").innerHTML = "";
    main.querySelector(".principal").textContent = "Salvar venda";
    main.querySelector("[role=alert]").textContent = "";
    delete form.dataset.precoOk;
  };
  function avisarPreco(form, altos) {
    const area = form.querySelector(".preco-alto");
    area.innerHTML = altos.map(i => `<div class="aviso"><b>Esse é o preço de UMA unidade?</b>
      <span>${esc(i.produto)} ${esc(i.tamanho)}: ${i.quantidade} × ${reais(i.unitario)} = <b>${reais(i.total)}</b>. O costume é ${reais(i.costume)} a unidade.</span>
      <button type="button" data-n="${i.n}" data-unit="${Math.round(i.unitario / i.quantidade * 100) / 100}">Não, ${reais(i.unitario)} é o total (${reais(i.unitario / i.quantidade)} cada)</button></div>`).join("")
      + `<small>Se o preço estiver certo, toque em "Salvar assim mesmo".</small>`;
    for (const b of area.querySelectorAll("button")) b.onclick = () => {
      itens.children[b.dataset.n].querySelectorAll("input")[2].value = b.dataset.unit.replace(".", ",");
      limparPreco();
      somar();
    };
    form.querySelector(".principal").textContent = "Salvar assim mesmo";
    area.scrollIntoView({ block: "nearest" });
  }
  itens.addEventListener("input", () => { if (form.dataset.precoOk != null) limparPreco(); });
  const taxa = () => {
    const forma = form.forma.value, bandeira = form.bandeira.value;
    // Corrigindo uma venda com a mesma forma e bandeira, vale a porcentagem da época.
    if (origem && forma === origem.forma_pagamento && bandeira === (origem.bandeira || "") && maquininha === (origem.maquininha || "")) {
      const base = totalProdutos(origem) + (origem.frete_por === "cliente" ? Number(origem.frete) : 0);
      return base ? Number(origem.taxa_valor || 0) / base : 0;
    }
    const daForma = taxasDa(forma);
    const geral = daForma.find(x => !x.bandeira);
    // Sem bandeira escolhida, o cartão usa a da Visa; bandeira escolhida sem taxa não pega a de outra.
    const t = bandeira ? daForma.find(x => x.bandeira === bandeira) || geral
      : geral || daForma.find(x => x.bandeira === "VISA") || daForma[0];
    return t ? Number(t.taxa) : 0;
  };
  const lerItens = () => [...itens.children].map(l => {
    const [p, q, u] = l.querySelectorAll("input");
    const quantidade = numero(q.value), unitario = numero(u.value);
    return { produto: acharNome(p.value) || p.value.trim(), tipo: l.dataset.tipo, tamanho: l.dataset.tamanho, quantidade, unitario,
      total: Math.round(quantidade * unitario * 100) / 100 };
  });
  // Venda nova começa sem resposta, para ele não esquecer. Na correção, vem o que já estava.
  const entrega = { tem: origem?.frete_por ? true : origem && !Number(origem.frete) ? false : null,
    por: origem?.frete_por || "", tipo: origem?.entrega_tipo || "" };
  const valorEntrega = () => entrega.tem && entrega.por ? numero(form.frete.value) : 0;
  // O que o cliente paga (e passa na maquininha): os produtos, mais a entrega quando é por conta dele.
  const cobrado = lista => soma(lista, i => i.total) + (entrega.por === "cliente" ? valorEntrega() : 0);
  const somar = () => {
    // Bandeira só existe no cartão. Numa correção sem trocar a forma, o que estava gravado fica.
    const cartao = form.forma.value.startsWith("Cartão");
    form.bandeira.closest("label").hidden = !cartao;
    const passa = comMaquininhas && naMaquininha(form.forma.value);
    // Link de pagamento só existe no crédito.
    const link = main.querySelector('[data-maquininha="Link"]');
    link.hidden = form.forma.value !== "Cartão de Crédito";
    if (link.hidden && maquininha === "Link") maquininha = "";
    for (const b of main.querySelectorAll("[data-maquininha]")) b.setAttribute("aria-pressed", b.dataset.maquininha === maquininha);
    const escolhida = form.bandeira.value, opcoesBandeira = cartao ? ativas(form.forma.value) : [];
    if (form.bandeira.dataset.forma !== form.forma.value) {
      form.bandeira.dataset.forma = form.forma.value;
      form.bandeira.innerHTML = `<option value="">Escolha</option>${opcoesBandeira.map(b => `<option>${esc(b)}</option>`).join("")}`;
      form.bandeira.value = origem && form.forma.value === origem.forma_pagamento ? origem.bandeira || "" : opcoesBandeira.includes(escolhida) ? escolhida : "";
    }
    // No cartão, a maquininha só é perguntada depois da bandeira.
    main.querySelector(".qual-maquininha").hidden = !passa || (cartao && !form.bandeira.value);
    const lista = lerItens();
    const total = soma(lista, i => i.total) + ajusteEntrega(entrega.por, valorEntrega());
    main.querySelector("#total").textContent = reais(total);
    const explica = valorEntrega() ? (entrega.por === "cliente" ? "Com a entrega" : "Descontada a entrega") : "Total da venda";
    main.querySelector("#taxa").textContent = taxa() ? `${explica} · ${naMaquininha(form.forma.value) ? "taxa da maquininha" : "taxa"}: ${reais(cobrado(lista) * taxa())}` : explica;
  };
  const marcarEntrega = () => {
    const tem = entrega.tem === null ? "" : entrega.tem ? "sim" : "nao";
    for (const b of main.querySelectorAll("[data-tem]")) b.setAttribute("aria-pressed", b.dataset.tem === tem);
    for (const b of main.querySelectorAll("[data-por]")) b.setAttribute("aria-pressed", b.dataset.por === entrega.por);
    for (const b of main.querySelectorAll("[data-entrega]")) b.setAttribute("aria-pressed", b.dataset.entrega === entrega.tipo);
    main.querySelector(".passo-por").hidden = !entrega.tem;
    main.querySelector(".passo-tipo").hidden = !(entrega.tem && entrega.por);
  };
  const responder = (campo, valor) => {
    entrega[campo] = valor;
    // "Não" apaga o que tinha sido preenchido.
    if (campo === "tem" && !valor) { entrega.por = entrega.tipo = ""; form.frete.value = ""; }
    main.querySelector("[role=alert]").textContent = "";
    marcarEntrega(); somar();
  };
  for (const b of main.querySelectorAll("[data-tem]")) b.onclick = () => responder("tem", b.dataset.tem === "sim");
  for (const b of main.querySelectorAll("[data-por]")) b.onclick = () => responder("por", b.dataset.por);
  for (const b of main.querySelectorAll("[data-entrega]")) b.onclick = () => responder("tipo", b.dataset.entrega);
  for (const b of main.querySelectorAll("[data-maquininha]")) b.onclick = () => {
    maquininha = b.dataset.maquininha;
    main.querySelector("[role=alert]").textContent = "";
    somar();
  };
  marcarEntrega();
  const linha = (i = {}) => {
    const l = document.createElement("div");
    l.className = "item";
    l.dataset.tipo = i.tipo || "";
    l.dataset.tamanho = i.tamanho || "";
    if (i.produto_nome) l.dataset.escolhido = "1";
    l.innerHTML = `<label>Produto<input required autocomplete="off" value="${esc(i.produto_nome)}"></label>
      <label>Qtd.<input inputmode="decimal" required value="${i.quantidade ?? 1}"></label>
      <label>Preço un.<input inputmode="decimal" required value="${i.valor_unitario ?? ""}"></label>
      <button type="button" class="leve tirar" aria-label="Remover produto">✕</button>
      <div class="tamanhos" role="group" aria-label="Tamanho"></div>`;
    const [p, , u] = l.querySelectorAll("input");
    const area = l.querySelector(".tamanhos");
    const escolher = v => {
      l.dataset.tipo = v.tipo || "";
      l.dataset.tamanho = v.tamanho || "";
      l.dataset.escolhido = "1";
      u.value = v.preco;
      mostrar();
      somar();
    };
    const mostrar = () => {
      area.innerHTML = "";
      const todos = porNome.get(acharNome(p.value)) || [];
      const marcado = v => Boolean(l.dataset.escolhido) && (v.tipo || "") === l.dataset.tipo && (v.tamanho || "") === l.dataset.tamanho;
      // Só os seis mais vendidos de cara; o resto fica atrás do "mais".
      const visiveis = l.dataset.mais || todos.length <= 7 ? todos : todos.filter((v, n) => n < 6 || marcado(v));
      for (const v of visiveis) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = [v.tipo, v.tamanho].filter(Boolean).join(" ") || "Único";
        b.setAttribute("aria-pressed", marcado(v));
        b.onclick = () => escolher(v);
        area.append(b);
      }
      if (visiveis.length < todos.length) {
        const mais = document.createElement("button");
        mais.type = "button";
        mais.className = "leve";
        mais.textContent = `+ ${todos.length - visiveis.length} tamanhos`;
        mais.onclick = () => { l.dataset.mais = "1"; mostrar(); };
        area.append(mais);
      }
    };
    // Trocar o produto limpa o tamanho; se só houver um, já fica escolhido.
    let anterior = acharNome(p.value);
    p.oninput = () => {
      const nome = acharNome(p.value);
      if (nome === anterior) return;
      anterior = nome;
      delete l.dataset.escolhido;
      delete l.dataset.mais;
      l.dataset.tipo = l.dataset.tamanho = u.value = "";
      const opcoes = porNome.get(nome) || [];
      if (opcoes.length === 1) escolher(opcoes[0]); else mostrar();
    };
    l.querySelector(".tirar").onclick = () => { if (itens.children.length > 1) { l.remove(); somar(); } };
    mostrar();
    itens.append(l);
    sugerir(p, nomes.map(n => ({ valor: n })));
  };
  (origem?.itens || [{}]).forEach(linha);
  somar();
  form.oninput = somar;
  // Diz se o cliente escolhido é novo ou retorno, contando as vindas antes da data da venda.
  const situacao = () => {
    const nome = form.cliente.value.trim(), alvo = main.querySelector("#retorno");
    const c = db.clientes.find(x => x.nome.toLowerCase() === nome.toLowerCase());
    if (!nome || semNome(nome) || (c && !temCodigoProprio()(c.id)))
      return void (alvo.textContent = nome ? "Sem código próprio: não entra em novo e retorno" : "");
    const antes = (c && vindasPorCliente(origem?.id).get(c.id) || []).filter(d => d < form.data.value);
    alvo.textContent = antes.length ? `Retorno: já veio ${vezes(antes.length)}, a última em ${dataBR(antes.at(-1))}` : "Cliente novo";
  };
  form.addEventListener("change", situacao);
  form.cliente.addEventListener("input", () => { main.querySelector("#retorno").textContent = ""; });
  situacao();
  form.cliente.onchange = () => {
    const c = db.clientes.find(x => x.codigo && x.codigo.toLowerCase() === form.cliente.value.trim().toLowerCase() && x.codigo !== "APS00000");
    const nome = c?.nome || acharIgual(db.clientes.map(x => x.nome), form.cliente.value);
    if (nome) form.cliente.value = nome;
  };
  const paraSugerir = db.clientes.map(x => ({ valor: x.nome, extra: x.codigo }));
  sugerir(form.cliente, paraSugerir);
  // Quando ele não pega o nome: marca a venda sem identificação e pede só a descrição.
  main.querySelector("#sem-nome").onclick = () => {
    form.cliente.value = "Sem Identificação";
    situacao();
    form.observacao.placeholder = "Como era a pessoa? (opcional)";
    form.observacao.focus();
  };
  // Abre o cadastro por cima da venda e devolve o cliente já escolhido, sem perder o que foi digitado.
  main.querySelector("#cliente-na-venda").onclick = () => {
    const digitado = form.cliente.value.trim();
    const jaExiste = acharIgual(db.clientes.map(x => x.nome), digitado);
    formCliente(null, jaExiste ? "" : digitado, (novo, jaEra) => {
      if (!jaEra) paraSugerir.push({ valor: novo.nome, extra: novo.codigo });
      form.cliente.value = novo.nome;
      situacao();
    });
  };
  main.querySelector("#mais").onclick = () => { linha(); itens.lastChild.querySelector("input").focus(); };
}

/* ---------- listas ---------- */
function comBusca(main, titulo, chave, montar, extra = "", dica = "Buscar") {
  main.innerHTML = `<div class="topo"><h1>${titulo}</h1><div class="filtros">
    <input type="search" placeholder="${dica}" aria-label="${dica}" value="${esc(filtro[chave])}">${extra}</div></div>
    <div class="cartao rolagem"></div>`;
  const area = main.querySelector(".rolagem");
  const busca = main.querySelector("input[type=search]");
  busca.oninput = () => { filtro[chave] = busca.value; montar(area, semAcento(busca.value)); };
  montar(area, semAcento(filtro[chave]));
}

function listaVendas(main) {
  const codigos = new Map(db.clientes.map(c => [c.id, c.codigo || ""]));
  const anos = [...new Set([...db.vendas.map(v => Number(v.data.slice(0, 4))), filtro.anoVenda || Number(hoje().slice(0, 4))])].sort();
  // As datas "De" e "Até" valem no lugar do mês e do ano.
  const periodo = () => `${filtro.anoVenda || "\\d{4}"}-${filtro.mesVenda ? String(filtro.mesVenda).padStart(2, "0") : "\\d{2}"}`;
  const soHoje = filtro.de === hoje() && filtro.ate === hoje();
  comBusca(main, "Vendas", "busca", (area, termo) => {
    const noPeriodo = new RegExp(`^${periodo()}-`);
    const lista = db.vendas
      .filter(v => !v.cancelada && (filtro.de ? v.data >= filtro.de && v.data <= filtro.ate : noPeriodo.test(v.data)))
      .filter(v => !termo || semAcento(`${v.cliente_nome} ${v.observacao || ""} ${codigos.get(v.cliente_id)} ${dataBR(v.data)} ${v.itens.map(i => i.produto_nome).join(" ")}`).includes(termo))
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
    area.innerHTML = `<p><small>${contarVendas(lista)} venda(s), ${contarItens(lista).toLocaleString("pt-BR")} item(ns), total de <b>${reais(soma(lista, totalVenda))}</b></small></p>
      <table><tr><th>Data</th><th>Cliente e produtos</th><th class="n">Total</th><th></th></tr>
      ${lista.slice(0, 100).map(v => `<tr><td>${dataBR(v.data)}</td>
        <td><b>${esc(v.cliente_nome)}</b><small>${v.itens.map(i => esc(`${Number(i.quantidade)}× ${i.produto_nome} ${i.tamanho}`)).join(", ")}</small>${v.observacao ? `<small>Obs.: ${esc(v.observacao)}</small>` : ""}</td>
        <td class="n">${reais(totalVenda(v))}<br><small>${esc(v.forma_pagamento)}</small>${v.entrega_tipo ? `<small>${esc(v.entrega_tipo)} ${reais(Number(v.frete))}${v.frete_por ? ` · ${v.frete_por}` : ""}</small>` : ""}</td>
        <td class="n"><button class="leve" data-corrigir="${v.id}">Corrigir</button><button class="leve" data-cancelar="${v.id}">Cancelar</button></td></tr>`).join("")
        || `<tr><td colspan="4">Nenhuma venda neste período.</td></tr>`}
      </table>${lista.length > 100 ? `<p><small>Mostrando as 100 mais recentes de ${lista.length}. Use a busca.</small></p>` : ""}`;
    for (const b of area.querySelectorAll("[data-corrigir]"))
      b.onclick = () => formVenda(db.vendas.find(v => v.id === Number(b.dataset.corrigir)));
    for (const b of area.querySelectorAll("[data-cancelar]"))
      b.onclick = () => confirmar("Cancelar venda", "Cancelar esta venda? Ela sai da lista e dos totais.", "Cancelar venda",
        () => Dados.cancelarVenda(Number(b.dataset.cancelar)));
  }, `<button type="button" id="hoje" aria-pressed="${soHoje}">Hoje</button>
      ${seletor("mesVenda", "Mês", [[0, "Todos os meses"], ...MESES.map((n, i) => [i + 1, n])], filtro.mesVenda)}
      ${seletor("anoVenda", "Ano", [[0, "Todos os anos"], ...anos.map(a => [a, a])], filtro.anoVenda)}
      <button type="button" id="datas" aria-pressed="${Boolean(filtro.de) && !soHoje}" aria-expanded="${Boolean(filtro.datasAbertas)}">Datas</button>
      <button class="principal" id="nova">+ Nova venda</button>
      ${filtro.datasAbertas ? `<div class="periodo">
        <label>De<input type="date" id="de" value="${filtro.de || ""}"></label>
        <label>até<input type="date" id="ate" value="${filtro.ate || ""}"></label></div>` : ""}`, "Cliente, código ou produto");
  // Escolher mês ou ano volta a valer no lugar das datas.
  for (const s of main.querySelectorAll(".topo select"))
    s.onchange = () => { filtro[s.id] = Number(s.value); filtro.de = filtro.ate = ""; filtro.datasAbertas = false; desenhar(); };
  const entre = (de, ate) => {
    // Só uma data preenchida vale como um dia; fora de ordem, troca.
    [filtro.de, filtro.ate] = [de || ate, ate || de].sort();
    desenhar();
  };
  main.querySelector("#hoje").onclick = () => {
    filtro.datasAbertas = false;
    soHoje ? entre("", "") : entre(hoje(), hoje());
  };
  main.querySelector("#datas").onclick = () => {
    filtro.datasAbertas = !filtro.datasAbertas;
    filtro.datasAbertas ? desenhar() : entre("", "");
  };
  for (const campo of main.querySelectorAll(".periodo input")) campo.onchange = () => {
    const v = campo.value;
    // Enquanto o ano está sendo digitado o campo passa por datas como 0002: espera ficar completo.
    if (v && v < "2000") return;
    if (!v) return entre("", "");
    // Um "De" depois do "Até" (ou o contrário) começa um período novo naquele dia.
    if (campo.id === "de") entre(v, filtro.ate >= v ? filtro.ate : v);
    else entre(filtro.de && filtro.de <= v ? filtro.de : v, v);
  };
  main.querySelector("#nova").onclick = () => formVenda();
}

function listaClientes(main) {
  const resumo = new Map();
  for (const v of db.vendas.filter(v => !v.cancelada)) {
    const r = resumo.get(v.cliente_id) || { total: 0, lista: [], ultima: "" };
    r.total += totalVenda(v); r.lista.push(v); if (v.data > r.ultima) r.ultima = v.data;
    resumo.set(v.cliente_id, r);
  }
  for (const r of resumo.values()) r.vezes = contarVendas(r.lista);
  const vindas = vindasPorCliente();
  filtro.retorno ??= "todos";
  const passa = c => filtro.retorno === "todos" || (filtro.retorno === "voltaram" ? vindas.get(c.id)?.length > 1 : vindas.get(c.id)?.length === 1);
  let observador;
  comBusca(main, "Clientes", "buscaCliente", (area, termo) => {
    observador?.disconnect();
    const lista = db.clientes.filter(c => passa(c) && semAcento(`${c.nome} ${c.codigo || ""}`).includes(termo))
      .sort((a, b) => !a.codigo - !b.codigo || (a.codigo || "").localeCompare(b.codigo || "") || a.nome.localeCompare(b.nome));
    area.innerHTML = `<p><small>${lista.length} cliente(s)</small></p>
      <table><thead><tr><th>Código</th><th>Cliente</th><th>Última compra</th><th class="n">Compras</th><th class="n">Total</th><th class="n">Ticket médio</th><th></th></tr></thead><tbody></tbody></table>
      <div class="fim"></div>`;
    const corpo = area.querySelector("tbody"), fim = area.querySelector(".fim");
    let mostrados = 0;
    // Entram mais clientes quando a rolagem chega perto do fim.
    const mais = () => {
      corpo.insertAdjacentHTML("beforeend", lista.slice(mostrados, mostrados += 60).map(c => { const r = resumo.get(c.id); return `<tr><td>${esc(c.codigo || "—")}</td><td><b>${esc(c.nome)}</b><br><small>${esc([c.contato, resumoRetorno(vindas.get(c.id))].filter(Boolean).join(" · "))}</small></td>
        <td>${r ? dataBR(r.ultima) : "—"}</td><td class="n">${r ? `<button class="leve" data-compras="${c.id}" aria-label="Ver compras de ${esc(c.nome)}"><u>${r.vezes}</u></button>` : 0}</td><td class="n">${reais(r?.total)}</td><td class="n">${r ? reais(r.total / r.vezes) : "—"}</td>
        <td class="n"><button class="leve" data-id="${c.id}">Editar</button></td></tr>`; }).join(""));
    };
    mais();
    observador = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || mostrados >= lista.length) return;
      mais();
      // Observa de novo: se o fim continuar visível, carrega o próximo bloco.
      observador.unobserve(fim); observador.observe(fim);
    }, { rootMargin: "400px" });
    observador.observe(fim);
    corpo.onclick = e => {
      const b = e.target.closest("[data-id]");
      if (b) formCliente(db.clientes.find(x => x.id === Number(b.dataset.id)));
      const h = e.target.closest("[data-compras]");
      if (h) verCompras(db.clientes.find(x => x.id === Number(h.dataset.compras)));
    };
  }, `<select id="retorno-filtro" aria-label="Novos ou retorno">${[["todos", "Todos"], ["voltaram", "Já voltaram"], ["uma", "Compraram só uma vez"]]
      .map(([v, n]) => `<option value="${v}" ${filtro.retorno === v ? "selected" : ""}>${n}</option>`).join("")}</select>
    <button class="principal" id="novo-cliente">+ Cliente</button>`, "Buscar por nome ou código");
  main.querySelector("#retorno-filtro").onchange = e => { filtro.retorno = e.target.value; desenhar(); };
  main.querySelector("#novo-cliente").onclick = () => formCliente();
}

// Tudo o que o cliente comprou, um produto por linha, da compra mais nova para a mais antiga.
function verCompras(c) {
  const vendas = db.vendas.filter(v => v.cliente_id === c.id && !v.cancelada).sort((a, b) => b.data.localeCompare(a.data));
  const itens = vendas.flatMap(v => v.itens.map(i => ({ data: v.data, observacao: v.observacao, ...i })));
  const comObservacao = itens.some(i => i.observacao);
  const janela = abrirJanela(`Compras de ${c.nome}`,
    `<p><small>${esc(c.codigo || "")} · ${contarVendas(vendas)} compra(s) · ${contarItens(vendas).toLocaleString("pt-BR")} item(ns) · ${reais(soma(itens, i => Number(i.valor_total)))}${vendas.length ? ` · ticket médio ${reais(soma(itens, i => Number(i.valor_total)) / contarVendas(vendas))}` : ""}</small>
      ${!temCodigoProprio()(c.id) || !vendas.length ? "" : `<br><small>Cliente desde ${dataBR(vendas.at(-1).data)} · ${resumoRetorno(vindasPorCliente().get(c.id))}</small>`}</p>
     <div class="rolagem"><table class="historico${comObservacao ? " com-obs" : ""}"><thead><tr><th>Data</th><th>Produto</th>${comObservacao ? "<th>Observação</th>" : ""}<th class="n">Qtd.</th><th class="n">Valor</th></tr></thead><tbody>
     ${itens.map(i => `<tr><td>${dataBR(i.data).slice(0, 6)}${i.data.slice(2, 4)}</td><td>${esc(i.produto_nome)}<br><small>${esc([i.tipo, i.tamanho].filter(Boolean).join(" "))}</small></td>${comObservacao ? `<td>${esc(i.observacao || "")}</td>` : ""}
       <td class="n">${Number(i.quantidade).toLocaleString("pt-BR")}</td><td class="n">${reais(Number(i.valor_total))}</td></tr>`).join("")}
     </tbody></table></div>`, () => {});
  janela.querySelector(".principal").remove();
  janela.querySelector(".rodape .fechar").textContent = "Fechar";
}

function formCliente(c, sugestao = "", aoCriar) {
  abrirJanela(c ? `Editar cliente ${c.codigo || ""}` : "Novo cliente",
    `${c ? "" : "<p><small>O código é gerado automaticamente.</small></p>"}
     ${campo("Nome", "nome", c?.nome ?? sugestao, "required")}${campo("Telefone ou contato", "contato", c?.contato)}
     <div class="parecidos" aria-live="polite"></div>`,
    async form => {
      const d = dados(form);
      if (!d.nome) throw new Error("preencha o nome");
      const igual = db.clientes.find(x => x.id !== c?.id && x.nome.toLowerCase() === d.nome.toLowerCase());
      if (!c && igual) throw new Error(`já existe ${igual.nome}, código ${igual.codigo || "sem código"}`);
      if (!c && avisarParecidos(form, d.nome, "Cadastrar mesmo assim", usar => {
        form.closest("dialog").close();
        if (aoCriar) aoCriar(usar, true);
        else { filtro.buscaCliente = usar.codigo || usar.nome; desenhar(); }
      })) throw new Error("confira os nomes parecidos");
      const novo = await Dados.salvarCliente({ ...c, nome: d.nome, contato: d.contato || null });
      if (!c) return () => {
        if (aoCriar) aoCriar(db.clientes.find(x => x.codigo === novo.codigo) || { nome: d.nome, codigo: novo.codigo });
        else filtro.buscaCliente = novo.codigo || d.nome;
        avisar(`Cliente cadastrado com o código ${novo.codigo}.`);
      };
    });
}

function listaProdutos(main) {
  filtro.abertos ??= new Set();
  comBusca(main, "Produtos", "buscaProduto", (area, termo) => {
    const lista = db.produtos.filter(p => (filtro.inativos || p.ativo) && semAcento(chaveProduto(p)).includes(termo))
      .sort((a, b) => chaveProduto(a).localeCompare(chaveProduto(b)));
    const grupos = new Map();
    for (const p of lista) grupos.set(p.nome, [...(grupos.get(p.nome) || []), p]);
    const linha = p => `<tr><td class="filho">${esc([p.tipo, p.tamanho].filter(Boolean).join(" ") || "Único")}${p.ativo ? "" : " <small>(inativo)</small>"}</td>
      <td class="marcar-estoque"><label><input type="checkbox" data-estoque="${p.id}" ${p.controla_estoque ? "checked" : ""}> <span>Controlar estoque</span></label><br><label><input type="checkbox" data-propria="${p.id}" ${p.producao_propria ? "checked" : ""}> <span>Fabricação nossa</span></label></td>
      <td class="n">${reais(Number(p.preco))}</td><td class="n">${p.custo == null ? "—" : reais(Number(p.custo))}</td>
      <td class="n">${p.custo == null || !Number(p.preco) ? "—" : `${Math.round((1 - p.custo / p.preco) * 100)}%`}</td>
      <td class="n"><button class="leve" data-custo="${p.id}">Custo</button><button class="leve" data-editar="${p.id}">Editar</button>
      <button class="leve" data-ativo="${p.id}">${p.ativo ? "Desativar" : "Ativar"}</button></td></tr>`;
    const inativos = db.produtos.filter(p => !p.ativo).length;
    area.innerHTML = `<p><small>${grupos.size} produto(s). Toque no nome para ver os tamanhos.</small>
        ${inativos ? `<button class="leve" id="inativos">${filtro.inativos ? "Esconder" : "Mostrar"} desativados (${inativos})</button>` : ""}</p>
      <table><tr><th>Produto</th><th>Estoque</th><th class="n">Preço</th><th class="n">Custo</th><th class="n">Margem</th><th></th></tr>
      ${[...grupos].map(([nome, itens]) => {
        const aberto = Boolean(termo) || filtro.abertos.has(nome);
        return `<tr><td colspan="6"><button class="grupo" data-grupo="${esc(nome)}" aria-expanded="${aberto}">${aberto ? "▾" : "▸"} <b>${esc(nome)}</b> <small>${itens.length} ${itens.length > 1 ? "tamanhos" : "tamanho"}${itens.some(p => p.controla_estoque) ? ` · ${itens.filter(p => p.controla_estoque).length} no estoque` : ""}</small></button><button type="button" class="lapis" data-renomear="${esc(nome)}" aria-label="Mudar o nome de ${esc(nome)}" title="Mudar o nome">${LAPIS}</button></td></tr>${aberto ? itens.map(linha).join("") : ""}`;
      }).join("") || `<tr><td colspan="6">Nenhum produto.</td></tr>`}</table>`;
    for (const b of area.querySelectorAll("[data-grupo]"))
      b.onclick = () => {
        const nome = b.dataset.grupo;
        if (!filtro.abertos.delete(nome)) filtro.abertos.add(nome);
        desenhar();
      };
    for (const b of area.querySelectorAll("[data-renomear]")) b.onclick = () => formNomeProduto(b.dataset.renomear);
    for (const c of area.querySelectorAll("[data-estoque]"))
      c.onchange = () => marcarProduto(achar(c.dataset.estoque), { controla_estoque: c.checked });
    // Marcar "Fabricação nossa" já liga o controle de estoque, senão a marca não teria efeito.
    for (const c of area.querySelectorAll("[data-propria]"))
      c.onchange = () => marcarProduto(achar(c.dataset.propria), c.checked ? { producao_propria: true, controla_estoque: true } : { producao_propria: false });
    const verInativos = area.querySelector("#inativos");
    if (verInativos) verInativos.onclick = () => { filtro.inativos = !filtro.inativos; desenhar(); };
    const achar = id => db.produtos.find(x => x.id === Number(id));
    for (const b of area.querySelectorAll("[data-editar]"))
      b.onclick = () => formProduto(achar(b.dataset.editar));
    for (const b of area.querySelectorAll("[data-custo]"))
      b.onclick = () => formCusto(achar(b.dataset.custo));
    for (const b of area.querySelectorAll("[data-ativo]"))
      b.onclick = () => {
        const p = achar(b.dataset.ativo);
        marcarProduto(p, { ativo: !p.ativo });
      };
  }, `<button class="principal" id="novo">+ Produto</button>`);
  main.querySelector("#novo").onclick = () => formProduto();
}

// A tela muda na hora e a gravação segue por trás; se falhar, a marca volta.
async function marcarProduto(p, campos, aviso) {
  const antes = Object.fromEntries(Object.keys(campos).map(k => [k, p[k]]));
  Object.assign(p, campos);
  desenhar();
  try { await Dados.salvarFicha(p.id, campos); if (aviso) avisar(aviso); }
  catch (erro) { Object.assign(p, antes); desenhar(); avisar(`Não salvou: ${erro.message}`); }
}

const LAPIS = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3"/></svg>`;

// Muda o nome em todos os tamanhos, e junto nas vendas, lotes e contagens já lançados.
function formNomeProduto(antigo) {
  abrirJanela("Nome do produto", `${campo("Nome", "nome", antigo, 'autocomplete="off" required')}
    <p><small>Vale para todos os tamanhos. O histórico de vendas e de lotes passa a mostrar o nome novo.</small></p>`,
    async form => {
      const novo = dados(form).nome.replace(/\s+/g, " ");
      if (!novo) throw new Error("escreva o nome");
      if (novo === antigo) return;
      if (db.produtos.some(p => p.nome !== antigo && p.nome.toLowerCase() === novo.toLowerCase())) throw new Error("já existe um produto com esse nome");
      await Dados.renomearProduto(antigo, novo);
      return () => filtro.abertos.delete(antigo) && filtro.abertos.add(novo);
    });
}

function formProduto(p) {
  const unicos = campo => [...new Set(db.produtos.map(x => x[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const lista = (id, valores) => `<datalist id="${id}">${valores.map(v => `<option value="${esc(v)}"></option>`).join("")}</datalist>`;
  const nomes = unicos("nome");
  // O custo só entra quando a coluna existe (fase 3).
  const form = abrirJanela(p ? "Editar produto" : "Novo produto",
    `${p ? `<p><b>${esc(chaveProduto(p))}</b></p>` : `<div>${campo("Produto (escolha um que já existe ou escreva um novo)", "nome", "", 'list="lista-nomes" autocomplete="off" required')}
       <small id="ja-tem" aria-live="polite"></small></div>
       <div class="duas">${campo("Tamanho (ex.: 5L)", "tamanho", "", 'list="lista-tamanhos" autocomplete="off"')}${campo("Tipo (ex.: Caixa, Pote, Copo)", "tipo", "", 'list="lista-tipos" autocomplete="off"')}</div>
       ${lista("lista-nomes", nomes)}${lista("lista-tamanhos", unicos("tamanho"))}${lista("lista-tipos", unicos("tipo"))}`}
     <div class="duas">${campo("Preço de venda", "preco", p?.preco, 'inputmode="decimal" required')}
       ${p?.ficha ? "" : campo("Custo de uma unidade", "custo", p?.custo, 'inputmode="decimal"')}</div>
     ${p?.ficha ? "<p><small>O custo deste produto vem da ficha, no botão Custo.</small></p>" : ""}`,
    async form => {
      const d = dados(form);
      const valores = { preco: numero(d.preco), ...(p?.ficha ? {} : d.custo ? { custo: numero(d.custo) } : p?.custo != null ? { custo: null } : {}) };
      if (p) return void await Dados.salvarProduto({ id: p.id, ...valores });
      // Vale a grafia que já está cadastrada, para não criar o mesmo produto duas vezes.
      const nome = acharIgual(nomes, d.nome) || d.nome;
      const tamanho = acharIgual(unicos("tamanho"), d.tamanho) || d.tamanho, tipo = acharIgual(unicos("tipo"), d.tipo) || d.tipo;
      const igual = db.produtos.find(x => x.nome === nome && (x.tamanho || "") === tamanho && (x.tipo || "") === tipo);
      if (igual) throw new Error(igual.ativo ? "esse tamanho já está cadastrado" : "esse tamanho já existe, desativado: mostre os desativados e toque em Ativar");
      await Dados.salvarProduto({ nome, tamanho, tipo, ativo: true, ...valores });
      return () => { filtro.abertos.add(nome); desenhar(); };
    });
  if (!p) form.nome.oninput = () => {
    const nome = acharIgual(nomes, form.nome.value.trim());
    form.querySelector("#ja-tem").textContent = nome
      ? `Já tem: ${db.produtos.filter(x => x.nome === nome).map(x => [x.tipo, x.tamanho].filter(Boolean).join(" ") || "Único").join(", ")}. Escreva o tamanho novo.` : "";
  };
}

/* ---------- financeiro ---------- */
const NATUREZAS = { PJ: "Empresa", PF: "Pessoal", "": "Tudo" };
filtro.natureza = "PJ";
filtro.situacao = "mes";
const situacao = c => c.pago_em ? "Paga" : c.vencimento < hoje() ? "Atrasada" : "A vencer";
const daNatureza = c => !filtro.natureza || c.natureza === filtro.natureza;
const seletor = (id, rotulo, opcoes, atual) => `<select id="${id}" aria-label="${rotulo}">${(Array.isArray(opcoes) ? opcoes : Object.entries(opcoes))
  .map(([v, n]) => `<option value="${v}" ${String(v) === String(atual) ? "selected" : ""}>${n}</option>`).join("")}</select>`;
const semContas = main => { main.innerHTML = `<div class="cartao"><h2>Falta criar a tabela de contas</h2><p>Rode o código da fase 2 no Supabase e recarregue a página.</p></div>`; };

async function gravarConta(acao) {
  try { await acao(); db = await Dados.carregar(); desenhar(); }
  catch (erro) { avisar(`Não salvou: ${erro.message}`); }
}

function somarMeses(data, n) {
  const [a, m, d] = data.split("-").map(Number);
  const ultimo = new Date(a, m + n, 0).getDate();
  return new Date(a, m - 1 + n, Math.min(d, ultimo)).toLocaleDateString("sv-SE");
}

// Parcelas de uma compra: o resto dos centavos vai na última.
function dividir(total, n, primeiro, intervalo) {
  const cada = Math.floor(total * 100 / n) / 100;
  return Array.from({ length: n }, (_, i) => ({
    valor: i === n - 1 ? Math.round((total - cada * (n - 1)) * 100) / 100 : cada,
    vencimento: intervalo === "mes" ? somarMeses(primeiro, i) : somarDias(primeiro, i * Number(intervalo)),
  }));
}
function somarDias(data, n) {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(a, m - 1, d + n).toLocaleDateString("sv-SE");
}
const fornecedores = () => [...new Set(db.contas.map(c => c.fornecedor).filter(Boolean))].sort((a, b) => a.localeCompare(b));

// As seguintes da mesma compra: gravadas juntas, com a mesma descrição, ainda não pagas e com vencimento depois desta.
const seguintesDa = conta => db.contas.filter(c => c.id !== conta.id && c.criado_em === conta.criado_em && !c.pago_em && c.vencimento > conta.vencimento
  && c.descricao === conta.descricao && c.natureza === conta.natureza && (c.fornecedor || "") === (conta.fornecedor || "") && (c.parcelas || 0) === (conta.parcelas || 0))
  .sort((a, b) => a.vencimento.localeCompare(b.vencimento));

function excluirConta(c) {
  const seguintes = seguintesDa(c), texto = `Excluir "${c.descricao}" de ${dataBR(c.vencimento)}? Não dá para desfazer.`;
  if (!seguintes.length) return confirmar("Excluir conta", texto, "Excluir", () => Dados.excluirConta(c.id));
  abrirJanela("Excluir conta", `<p>${esc(texto)}</p>
    <label class="liga"><input type="radio" name="quais" value="uma" checked> <span>Só esta</span></label>
    <label class="liga"><input type="radio" name="quais" value="todas"> <span>Esta e ${seguintes.length === 1 ? "a próxima pendente" : `as próximas ${seguintes.length} pendentes`} (até ${dataBR(seguintes.at(-1).vencimento)})</span></label>
    <small>As já pagas não são excluídas.</small>`,
    async form => {
      // Esta por último: se falhar no meio, ela continua na tela para tentar de novo.
      if (form.quais.value === "todas") for (const x of seguintes) await Dados.excluirConta(x.id);
      await Dados.excluirConta(c.id);
    }, "Excluir");
}

function formConta(conta) {
  const categorias = [...new Set(["Mercadoria", ...db.contas.map(c => c.categoria)])].sort();
  const escolha = (nome, opcoes, atual) => `<input type="hidden" name="${nome}" value="${atual}"><div class="tamanhos escolha" data-campo="${nome}" role="group">${opcoes
    .map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === atual}">${n}</button>`).join("")}</div>`;
  const seguintes = conta ? seguintesDa(conta) : [];
  const form = abrirJanela(conta ? "Editar conta" : "Nova conta", `
    <div class="duas">
      ${campo("Fornecedor (se for compra)", "fornecedor", conta?.fornecedor || "", 'autocomplete="off"')}
      ${campo("Descrição", "descricao", conta?.descricao, "")}
      ${campo("Categoria", "categoria", conta?.categoria, 'list="categorias"')}
      <label>De quem é<select name="natureza"><option value="PJ">Empresa</option><option value="PF" ${conta?.natureza === "PF" ? "selected" : ""}>Pessoal</option></select></label>
    </div>
    <p class="rotulo">Tipo</p>
    ${escolha("criterio", [["Fixa", "Fixa"], ["Variável", "Variável"]], conta?.criterio || "Variável")}
    ${conta ? "" : `<p class="rotulo">Como vai pagar</p>${escolha("modo", [["vista", "À vista"], ["parcelado", "Parcelado"], ["repete", "Repete todo mês"]], "vista")}`}
    <div class="duas">
      ${campo("Valor", "valor", conta?.valor, 'inputmode="decimal" required')}
      <label class="so-parcelado">Número de parcelas<input name="parcelas" type="number" min="2" max="48" value="2"></label>
      ${campo("Vencimento", "vencimento", conta?.vencimento || hoje(), 'type="date" required')}
      <label class="so-parcelado">Intervalo<select name="intervalo"><option value="mes">Todo mês</option><option value="7">A cada 7 dias</option><option value="14">A cada 14 dias</option><option value="30">A cada 30 dias</option></select></label>
      <label class="so-repete">Por quantos meses<input name="meses" type="number" min="2" max="60" value="12"></label>
      ${campo("Pago em (em branco se não pagou)", "pago_em", conta?.pago_em, 'type="date"')}
    </div>
    <div class="parcelas so-parcelado" aria-live="polite"></div>
    ${seguintes.length ? `<label class="liga"><input type="checkbox" name="seguintes" checked> <span>Corrigir também ${seguintes.length === 1 ? "a próxima" : `as próximas ${seguintes.length}`} (até ${dataBR(seguintes.at(-1).vencimento)})</span></label>
      <small>Vale para o que você mudar em valor, descrição, fornecedor, categoria e tipo. As datas e as já pagas não mudam.</small>` : ""}
    <datalist id="categorias">${categorias.map(c => `<option value="${esc(c)}">`).join("")}</datalist>`,
    async form => {
      const f = dados(form);
      const descricao = f.descricao || f.fornecedor;
      if (!descricao) throw new Error("preencha o fornecedor ou a descrição");
      const base = { descricao, fornecedor: f.fornecedor || null, categoria: f.categoria || (f.fornecedor ? "Mercadoria" : "Outros"),
        natureza: f.natureza, criterio: f.criterio, valor: numero(f.valor), vencimento: f.vencimento };
      if (conta) {
        // Para as próximas vai só o que mudou agora, para não apagar diferença de centavos entre parcelas.
        const mudou = Object.fromEntries(["descricao", "fornecedor", "categoria", "natureza", "criterio", "valor"]
          .filter(k => k === "valor" ? base.valor !== Number(conta.valor) : (base[k] || "") !== (conta[k] || ""))
          .map(k => [k, base[k]]));
        // Primeiro as próximas: se falhar no meio, esta continua igual e dá para salvar de novo.
        if (form.seguintes?.checked && Object.keys(mudou).length) for (const c of seguintes) await Dados.salvarConta(c.id, mudou);
        return void await Dados.salvarConta(conta.id, { ...base, pago_em: f.pago_em || null });
      }
      if (!(base.valor > 0)) throw new Error("preencha o valor");
      const linhas = f.modo === "parcelado"
        ? [...form.querySelectorAll(".parcelas .parcela")].map((l, i, todas) => ({ vencimento: l.querySelector("[type=date]").value,
            valor: numero(l.querySelector("[inputmode]").value), parcela: i + 1, parcelas: todas.length }))
        : Array.from({ length: f.modo === "repete" ? Number(f.meses) || 1 : 1 }, (_, i) => ({ vencimento: somarMeses(base.vencimento, i) }));
      if (linhas.some(l => !l.vencimento || (f.modo === "parcelado" && !(l.valor > 0)))) throw new Error("confira as datas e os valores das parcelas");
      await Dados.incluirContas(linhas.map((l, i) => ({ parcela: null, parcelas: null, ...base, ...l, pago_em: !i && f.pago_em ? f.pago_em : null })));
    });
  const parcelar = () => {
    const area = form.querySelector(".parcelas"), total = numero(form.valor.value), n = Math.min(48, Number(form.parcelas.value));
    if (conta || form.modo.value !== "parcelado" || !(total > 0) || !(n >= 2) || !form.vencimento.value) return void (area.innerHTML = "");
    area.innerHTML = dividir(total, n, form.vencimento.value, form.intervalo.value).map((p, i) => `<div class="parcela"><b>${i + 1}/${n}</b>
      <input type="date" value="${p.vencimento}" aria-label="Vencimento da parcela ${i + 1}">
      <input inputmode="decimal" value="${p.valor.toFixed(2).replace(".", ",")}" aria-label="Valor da parcela ${i + 1}"></div>`).join("") + `<small class="soma"></small>`;
    somaParcelas();
  };
  const somaParcelas = () => {
    const alvo = form.querySelector(".parcelas .soma");
    if (!alvo) return;
    const somado = soma([...form.querySelectorAll(".parcelas [inputmode]")], i => numero(i.value));
    alvo.textContent = `Soma das parcelas: ${reais(somado)}${Math.abs(somado - numero(form.valor.value)) > 0.001 ? " (diferente do valor total)" : ""}`;
  };
  const ajustar = () => {
    const modo = conta ? "vista" : form.modo.value;
    for (const [classe, m] of [[".so-parcelado", "parcelado"], [".so-repete", "repete"]])
      for (const el of form.querySelectorAll(classe)) el.hidden = modo !== m;
    const rotulo = (nome, texto) => { form[nome].parentElement.firstChild.textContent = texto; };
    rotulo("valor", { vista: "Valor", parcelado: "Valor total da compra", repete: "Valor de cada mês" }[modo]);
    rotulo("vencimento", { vista: "Vencimento", parcelado: "1º vencimento", repete: "1º vencimento" }[modo]);
    parcelar();
  };
  for (const g of form.querySelectorAll(".escolha")) g.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    form[g.dataset.campo].value = b.dataset.v;
    for (const x of g.children) x.setAttribute("aria-pressed", x === b);
    if (g.dataset.campo === "modo") ajustar();
  };
  for (const nome of ["valor", "parcelas", "vencimento", "intervalo"]) form[nome].addEventListener("input", parcelar);
  form.querySelector(".parcelas").addEventListener("input", somaParcelas);
  sugerir(form.fornecedor, fornecedores().map(valor => ({ valor })));
  ajustar();
}

function listaContas(main) {
  if (!db.contas) return semContas(main);
  const mm = `${filtro.ano}-${String(filtro.mes).padStart(2, "0")}`;
  const todos = fornecedores();
  if (!todos.includes(filtro.fornecedor)) filtro.fornecedor = "";
  const minhas = db.contas.filter(c => daNatureza(c) && (!filtro.criterio || c.criterio === filtro.criterio)
    && (!filtro.fornecedor || c.fornecedor === filtro.fornecedor));
  const atrasadas = minhas.filter(c => situacao(c) === "Atrasada");
  const doMes = minhas.filter(c => c.vencimento.startsWith(mm));
  // Cada conta aparece só no mês em que vence, mesmo que tenha sido paga em outro.
  const pagasDoMes = doMes.filter(c => c.pago_em);
  const pendentes = doMes.filter(c => !c.pago_em), vencidas = pendentes.filter(c => situacao(c) === "Atrasada").length;
  const lista = (filtro.situacao === "abertas" ? doMes.filter(c => !c.pago_em)
    : filtro.situacao === "atrasadas" ? atrasadas : filtro.situacao === "pagas" ? pagasDoMes : [...doMes]).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const anos = Object.fromEntries([...new Set([...db.contas.map(c => c.vencimento.slice(0, 4)), String(filtro.ano)])].sort().map(a => [a, a]));

  main.innerHTML = `<div class="topo fixo"><h1>Contas</h1><div class="filtros">
      ${seletor("natureza", "De quem", NATUREZAS, filtro.natureza)}
      ${seletor("criterio", "Tipo", [["", "Fixas e variáveis"], ["Fixa", "Fixas"], ["Variável", "Variáveis"]], filtro.criterio || "")}
      ${todos.length ? seletor("fornecedor", "Fornecedor", [["", "Todos os fornecedores"], ...todos.map(x => [esc(x), esc(x)])], esc(filtro.fornecedor || "")) : ""}
      ${seletor("situacao", "Mostrar", { mes: "Todas", abertas: "Pendentes", pagas: "Pagas" }, filtro.situacao)}
      ${seletor("mes", "Mês", Object.fromEntries(MESES.map((n, i) => [i + 1, n])), filtro.mes)}
      ${seletor("ano", "Ano", anos, filtro.ano)}
      <button class="principal" id="nova">+ Conta</button></div></div>
    <div class="grade kpis">
      <div class="cartao clicavel" id="ver-atrasadas" role="button" tabindex="0" aria-pressed="${filtro.situacao === "atrasadas"}"><small>Atrasadas, de todos os meses</small><strong>${reais(soma(atrasadas, c => c.valor))}</strong><em>${atrasadas.length} conta(s). Toque para ${filtro.situacao === "atrasadas" ? "voltar" : "ver"}.</em></div>
      <div class="cartao"><small>Pendentes de ${MESES[filtro.mes - 1]}</small><strong>${reais(soma(pendentes, c => c.valor))}</strong><em>${vencidas} atrasada(s), ${pendentes.length - vencidas} a vencer</em></div>
      <div class="cartao"><small>Pagas de ${MESES[filtro.mes - 1]}</small><strong>${reais(soma(pagasDoMes, c => c.valor))}</strong><em>${pagasDoMes.length} conta(s)</em></div>
      <div class="cartao"><small>Fixas em ${MESES[filtro.mes - 1]}</small><strong>${reais(soma(doMes.filter(c => c.criterio === "Fixa"), c => c.valor))}</strong></div>
      <div class="cartao"><small>Variáveis em ${MESES[filtro.mes - 1]}</small><strong>${reais(soma(doMes.filter(c => c.criterio !== "Fixa"), c => c.valor))}</strong></div>
    </div>
    ${db.contas.length ? "" : `<div class="cartao form" style="margin-bottom:12px"><h2>Trazer as contas da planilha</h2><p>Escolha o arquivo <b>financeiro.json</b>.</p><input type="file" id="arquivo" accept=".json" aria-label="Arquivo de contas"></div>`}
    <div class="cartao rolagem"><table><tr><th>Vence</th><th>Conta</th><th class="n">Valor</th><th></th></tr>
      ${lista.map(c => `<tr><td>${dataBR(c.vencimento)}</td>
        <td><b>${esc(c.descricao)}</b>${c.parcelas ? ` <small>${c.parcela}/${c.parcelas}</small>` : ""}<br><small>${c.fornecedor && c.fornecedor !== c.descricao ? `${esc(c.fornecedor)} · ` : ""}${esc(c.categoria)} · ${c.criterio} · ${NATUREZAS[c.natureza]} · <span class="${situacao(c) === "Atrasada" ? "atraso" : ""}">${situacao(c) === "Atrasada" ? "⚠ " : ""}${situacao(c)}${c.pago_em ? ` em ${dataBR(c.pago_em)}` : ""}</span></small></td>
        <td class="n">${reais(Number(c.valor))}</td>
        <td class="n"><span class="chave" role="group" aria-label="Situação">${[["1", "Paga"], ["", "Pendente"]].map(([v, n]) => `<button data-pagar="${c.id}" data-paga="${v}" aria-pressed="${Boolean(c.pago_em) === Boolean(v)}">${n}</button>`).join("")}</span><button class="leve" data-editar="${c.id}">Editar</button><button class="leve" data-excluir="${c.id}">Excluir</button></td></tr>`).join("")
        || `<tr><td colspan="4">Nenhuma conta aqui.</td></tr>`}</table></div>`;

  alturaMenu();
  for (const s of main.querySelectorAll(".topo select"))
    s.onchange = () => { filtro[s.id] = ["mes", "ano"].includes(s.id) ? Number(s.value) : s.value; desenhar(); };
  main.querySelector("#nova").onclick = () => formConta();
  const verAtrasadas = main.querySelector("#ver-atrasadas");
  verAtrasadas.onclick = () => { filtro.situacao = filtro.situacao === "atrasadas" ? "mes" : "atrasadas"; desenhar(); };
  verAtrasadas.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); verAtrasadas.click(); } };
  const arquivo = main.querySelector("#arquivo");
  if (arquivo) arquivo.onchange = e => gravarConta(async () => Dados.importarContas(JSON.parse(await e.target.files[0].text()).contas));
  const achar = id => db.contas.find(c => c.id === Number(id));
  for (const b of main.querySelectorAll("[data-pagar]"))
    b.onclick = () => {
      const c = achar(b.dataset.pagar), paga = Boolean(b.dataset.paga);
      // Tocar no lado já marcado não muda nada, para não perder a data do pagamento.
      if (paga !== Boolean(c.pago_em)) gravarConta(() => Dados.salvarConta(c.id, { pago_em: paga ? hoje() : null }));
    };
  for (const b of main.querySelectorAll("[data-editar]"))
    b.onclick = () => formConta(achar(b.dataset.editar));
  for (const b of main.querySelectorAll("[data-excluir]"))
    b.onclick = () => { const c = achar(b.dataset.excluir);
      excluirConta(c); };
}

// Até onde vai o extrato enviado de cada maquininha.
const extratoAte = () => {
  const ate = {};
  for (const p of db.extrato || []) if (!ate[p.maquininha] || p.data > ate[p.maquininha]) ate[p.maquininha] = p.data;
  return ate;
};

// As taxas pagas: dentro do período dos extratos vale o que a maquininha cobrou de verdade,
// com ou sem venda lançada. Depois disso, a taxa calculada em cada venda. Uma nunca soma com a outra.
function taxasCobradas(vendas) {
  const ate = extratoAte();
  const ultimo = Object.values(ate).sort().at(-1) || "";
  const coberta = v => /^(Cartão|Pix)/.test(v.forma_pagamento || "")
    && v.data <= (v.maquininha ? ate[v.maquininha === "InfinitePay" ? "InfinitePay" : "Stone"] || "" : ultimo);
  return [
    ...(db.extrato || []).filter(p => Number(p.taxa) > 0).map(p => ({ data: p.data, nome: p.maquininha, maquininha: p.maquininha, operacao: p.operacao,
      bandeira: p.bandeira, vendido: Number(p.valor), taxa: Number(p.taxa) })),
    ...vendas.filter(v => Number(v.taxa_valor) > 0 && !coberta(v)).map(v => ({ data: v.data, nome: v.cliente_nome,
      maquininha: v.maquininha === "Link" ? "Stone" : v.maquininha || "Não informada",
      operacao: v.forma_pagamento || "Não informado", bandeira: v.bandeira || "",
      vendido: totalProdutos(v) + (v.frete_por === "cliente" ? Number(v.frete) : 0), taxa: Number(v.taxa_valor) })),
  ];
}

// Quanto ficou para cada maquininha, por operação e bandeira.
function cartaoTaxas(cobradas, periodo, rotulo) {
  const doPeriodo = cobradas.filter(t => t.data.startsWith(periodo));
  const total = l => `<td class="n">${reais(soma(l, x => x.vendido))}</td><td class="n">${reais(soma(l, x => x.taxa))}</td>`;
  // Antes das maquininhas no banco, o quadro é um só.
  const maquininhas = db.extrato
    ? ["Stone", "InfinitePay", "Não informada"].map(m => [m, doPeriodo.filter(t => t.maquininha === m)]).filter(([, l]) => l.length)
    : [["", doPeriodo]];
  const linhas = lista => {
    const grupos = new Map();
    for (const x of lista) {
      const chave = `${x.operacao}|${x.bandeira || ""}`;
      grupos.set(chave, [...(grupos.get(chave) || []), x]);
    }
    return [...grupos].sort((a, b) => soma(b[1], x => x.taxa) - soma(a[1], x => x.taxa))
      .map(([k, l]) => { const [operacao, bandeira] = k.split("|"); return `<tr><td>${esc(operacao)}${bandeira ? `<br><small>${esc(bandeira)}</small>` : ""}</td>${total(l)}</tr>`; }).join("");
  };
  return `<div class="cartao rolagem"><h2>Taxas da maquininha ${rotulo}</h2>
    <table><tr><th>Operação</th><th class="n">Vendido</th><th class="n">Taxa</th></tr>
      ${maquininhas.map(([m, l]) => `${m ? `<tr class="maquina"><td>${esc(m)}</td>${total(l)}</tr>` : ""}${linhas(l)}`).join("")}
      ${doPeriodo.length ? `<tr class="fecho"><td>Total</td>${total(doPeriodo)}</tr>` : `<tr><td colspan="3">Nenhuma taxa neste período.</td></tr>`}</table></div>`;
}

// Envio dos extratos, em Ajustes. Mandar o mesmo arquivo de novo não duplica nada.
function cartaoExtratos() {
  const linhas = ["Stone", "InfinitePay"].map(m => {
    const l = db.extrato.filter(p => p.maquininha === m);
    return l.length ? `<tr><td>${m}<br><small>até ${dataBR(extratoAte()[m])}</small></td><td class="n">${l.length}</td><td class="n">${reais(soma(l, p => Number(p.taxa)))}</td></tr>`
      : `<tr><td>${m}</td><td class="n">0</td><td class="n">—</td></tr>`;
  });
  return `<div class="cartao"><h2>Extratos das maquininhas</h2>
    <p class="sub">Uma vez por mês, envie o relatório de vendas da Stone e o da InfinitePay (.csv ou .xlsx). O Caixa passa a usar a taxa cobrada de verdade.</p>
    <table><tr><th>Maquininha</th><th class="n">Pagamentos</th><th class="n">Taxa total</th></tr>${linhas.join("")}</table>
    <label>Enviar extrato<input type="file" id="arquivo-extrato" accept=".csv,.xlsx" multiple></label>
    <p id="aviso-extrato" role="status"></p></div>`;
}
function ligarExtratos(main) {
  const campo = main.querySelector("#arquivo-extrato");
  if (!campo) return;
  campo.onchange = async () => {
    const aviso = main.querySelector("#aviso-extrato");
    campo.disabled = true; aviso.textContent = "Lendo…";
    try {
      const lidos = [];
      for (const arquivo of campo.files) lidos.push(...await lerExtrato(arquivo));
      const conhecidas = new Set(db.extrato.map(p => p.chave));
      const novos = [...new Map(lidos.filter(p => !conhecidas.has(p.chave)).map(p => [p.chave, p])).values()];
      if (novos.length) await Dados.incluirExtrato(novos);
      db = await Dados.carregar(); desenhar();
      avisar(novos.length ? `${novos.length} pagamento(s) novo(s).` : "Nada novo nesse arquivo.");
    } catch (erro) { campo.disabled = false; campo.value = ""; aviso.textContent = `Não deu certo: ${erro.message}`; }
  };
}

const BANDEIRAS = ["VISA", "MASTERCARD", "ELO", "HIPER", "HIPERCARD", "AMERICANEXPRESS"];
const porExtenso = taxa => (Math.round(taxa * 100000) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
function lerTaxa(texto) {
  const valor = Number(texto.replace("%", "").trim().replace(",", "."));
  if (!(valor >= 0 && valor < 30)) throw new Error("escreva a taxa em porcentagem, por exemplo 3,15");
  return Math.round(valor * 1000) / 100000;
}

// Cada forma de pagamento abre para mostrar os campos de taxa (nos cartões, um por bandeira).
function telaAjustes(main) {
  const abertas = filtro.ajustesAbertos ||= new Set();
  const formas = todasFormas();
  // Com as maquininhas no banco, cartão e Pix na maquininha têm um quadro para cada uma.
  const quadros = formas.flatMap(forma => !db.extrato || !naMaquininha(forma) ? [{ forma, chave: "", nome: forma }]
    : Object.entries(MAQUININHAS).filter(([k]) => k !== "Link" || forma === "Cartão de Crédito")
      .map(([chave, m]) => ({ forma, chave, nome: `${forma} · ${m}` })));
  const grupos = quadros.map(({ forma, chave, nome }) => {
    const taxas = db.taxas.filter(t => t.forma === forma && (!db.extrato || !naMaquininha(forma) || (t.maquininha || "") === chave));
    const cartao = forma.startsWith("Cartão");
    const bandeiras = cartao || taxas.some(t => t.bandeira)
      ? [...new Set([...(cartao ? BANDEIRAS : []), ...taxas.map(t => t.bandeira).filter(Boolean), ...(cartao ? [] : [""])])] : [""];
    const linhas = bandeiras.map(bandeira => ({ bandeira, t: taxas.find(t => t.bandeira === bandeira) }));
    const valores = [...new Set(taxas.filter(t => Number(t.taxa) > 0).map(t => Number(t.taxa)))].sort((a, b) => a - b);
    const resumo = !valores.length ? "Sem taxa" : valores.length === 1 ? `${porExtenso(valores[0])}%` : `${porExtenso(valores[0])}% a ${porExtenso(valores.at(-1))}%`;
    return { forma, nome, rotulo: nome === forma ? forma : MAQUININHAS[chave], cartao, linhas, resumo, criada: !FORMAS_FIXAS.includes(forma),
      extra: db.extrato ? { maquininha: chave } : {} };
  });
  // Cada quadro tem o seu formulário. Quem passa na maquininha abre primeiro a forma, depois a maquininha.
  const quadro = (g, k) => `<details data-k="${k}" ${abertas.has(g.nome) ? "open" : ""}><summary><span>${esc(g.rotulo)}</span><em>${g.resumo}</em></summary>
        <form data-k="${k}">
          ${g.cartao ? `<p class="sub">Desmarque a bandeira que ele não usa: ela some da venda.</p>` : ""}
          ${g.linhas.map((l, n) => `<div class="linha-taxa">${g.cartao
              ? `<label class="liga"><input type="checkbox" name="a${n}" ${l.t ? "checked" : ""}> <span>${esc(l.bandeira)}</span></label>`
              : `<span>${esc(l.bandeira || (g.linhas.length > 1 ? "Outras bandeiras" : "Taxa"))}</span>`}
            <span><input name="t${n}" inputmode="decimal" autocomplete="off" aria-label="Taxa de ${esc(l.bandeira || g.forma)}" placeholder="0" ${g.cartao && !l.t ? "disabled" : ""} value="${l.t && Number(l.t.taxa) > 0 ? porExtenso(l.t.taxa) : ""}"> %</span></div>`).join("")}
          <p role="alert" class="atraso"></p>
          <div class="acoes"><button class="principal">Salvar</button>
            ${g.forma.startsWith("Cartão") ? `<button type="button" class="leve" data-bandeira="${k}">+ Outra bandeira</button>` : ""}
            ${g.criada ? `<button type="button" class="leve" data-remover="${k}">Excluir esta forma</button>` : ""}</div>
        </form></details>`;
  const secao = forma => {
    const dela = grupos.map((g, k) => [g, k]).filter(([g]) => g.forma === forma);
    if (dela.length === 1) return quadro(...dela[0]);
    return `<details data-forma="${esc(forma)}" ${abertas.has(forma) ? "open" : ""}><summary><span>${esc(forma)}</span></summary>
      <div class="maquininhas">${dela.map(x => quadro(...x)).join("")}</div></details>`;
  };
  main.innerHTML = `<div class="topo"><h1>Ajustes</h1></div>
    <div class="ajustes"><div class="cartao"><h2>Formas de pagamento</h2>
      <p class="sub">Toque em uma forma para ver e mudar a taxa. Vale para as próximas vendas; as já lançadas não mudam.</p>
      ${formas.map(forma => secao(forma)).join("")}
      <button type="button" id="nova-forma">+ Nova forma de pagamento</button></div>
    ${db.extrato ? cartaoExtratos() : ""}</div>`;
  ligarExtratos(main);

  for (const d of main.querySelectorAll("details[data-forma]")) d.ontoggle = () => d.open ? abertas.add(d.dataset.forma) : abertas.delete(d.dataset.forma);
  for (const d of main.querySelectorAll("details[data-k]")) d.ontoggle = () => {
    const { nome } = grupos[d.dataset.k];
    d.open ? abertas.add(nome) : abertas.delete(nome);
  };
  for (const caixa of main.querySelectorAll(".liga input")) caixa.onchange = () => {
    const campoTaxa = caixa.form[caixa.name.replace("a", "t")];
    campoTaxa.disabled = !caixa.checked;
    if (caixa.checked) campoTaxa.focus(); else campoTaxa.value = "";
  };
  for (const form of main.querySelectorAll("form[data-k]")) form.onsubmit = async e => {
    e.preventDefault();
    const g = grupos[form.dataset.k], botao = form.querySelector(".principal"), alerta = form.querySelector("[role=alert]");
    botao.disabled = true; alerta.textContent = "";
    try {
      // Confere todos os campos antes de gravar o primeiro.
      const lidos = g.linhas.map((l, n) => {
        const texto = form[`t${n}`].value.trim(), ligada = !g.cartao || form[`a${n}`].checked;
        if (g.cartao && ligada && !texto) throw new Error(`escreva a taxa da ${l.bandeira} ou desmarque a bandeira`);
        return { ...l, taxa: ligada && texto ? lerTaxa(texto) : null };
      });
      for (const l of lidos) {
        if (l.t && l.taxa === null) {
          if (g.criada && !l.bandeira) await Dados.salvarTaxa(l.t.id, { forma: g.forma, bandeira: "", taxa: 0, ...g.extra });
          else await Dados.excluirTaxa(l.t.id);
        } else if (l.taxa !== null && (!l.t || Number(l.t.taxa) !== l.taxa)) {
          await Dados.salvarTaxa(l.t?.id, { forma: g.forma, bandeira: l.bandeira, taxa: l.taxa, ...g.extra });
        }
      }
      db = await Dados.carregar(); desenhar(); avisar("Salvo.");
    } catch (erro) { botao.disabled = false; alerta.textContent = `Não salvou: ${erro.message}`; }
  };
  main.querySelector("#nova-forma").onclick = () => abrirJanela("Nova forma de pagamento",
    `${campo("Nome", "forma", "", 'autocomplete="off" required')}${campo("Taxa (%)", "taxa", "", 'inputmode="decimal" placeholder="0 = sem taxa"')}`,
    async form => {
      const d = dados(form);
      if (!d.forma) throw new Error("escreva o nome da forma de pagamento");
      if (formas.some(f => f.toLowerCase() === d.forma.toLowerCase())) throw new Error("essa forma de pagamento já existe");
      await Dados.salvarTaxa(undefined, { forma: d.forma, bandeira: "", taxa: lerTaxa(d.taxa) });
      return () => abertas.add(d.forma);
    });
  for (const b of main.querySelectorAll("[data-bandeira]")) b.onclick = () => {
    const g = grupos[b.dataset.bandeira];
    abrirJanela(`Outra bandeira · ${g.nome}`,
      `${campo("Bandeira", "bandeira", "", 'autocomplete="off" required')}${campo("Taxa (%)", "taxa", "", 'inputmode="decimal" required')}`,
      async form => {
        const d = dados(form), bandeira = d.bandeira.toUpperCase();
        if (!bandeira) throw new Error("escreva o nome da bandeira");
        if (g.linhas.some(l => l.bandeira === bandeira)) throw new Error("essa bandeira já está na lista");
        await Dados.salvarTaxa(undefined, { forma: g.forma, bandeira, taxa: lerTaxa(d.taxa), ...g.extra });
      });
  };
  for (const b of main.querySelectorAll("[data-remover]")) b.onclick = () => {
    const g = grupos[b.dataset.remover];
    confirmar("Excluir forma de pagamento", `Excluir ${g.forma}? As vendas já lançadas não mudam.`, "Excluir", async () => {
      for (const l of g.linhas) if (l.t) await Dados.excluirTaxa(l.t.id);
    });
  };
}

function telaCaixa(main) {
  if (!db.contas) return semContas(main);
  const { ano, mes } = filtro;
  const vendas = db.vendas.filter(v => !v.cancelada && v.data.startsWith(`${ano}-`));
  const pessoal = filtro.natureza === "PF";
  const corridas = pessoal ? [] : vendas.filter(v => v.frete_por)
    .map(v => ({ descricao: `Entrega ${v.entrega_tipo} · ${v.cliente_nome}`, categoria: "Entregas", pago_em: v.data, valor: Number(v.frete) }));
  const cobradas = taxasCobradas(vendas).filter(t => t.data.startsWith(`${ano}-`));
  const taxas = pessoal ? [] : cobradas
    .map(t => ({ descricao: `Taxa da maquininha · ${t.nome}`, categoria: "Taxas da maquininha", pago_em: t.data, valor: t.taxa }));
  const pagas = [...db.contas.filter(c => daNatureza(c) && c.pago_em?.startsWith(`${ano}-`)), ...corridas, ...taxas];
  // No caixa entra o que o cliente pagou; a corrida sai, seja quem for que pagou.
  // Entra o valor cheio e a taxa da maquininha aparece como saída. No "Pessoal", que não lista
  // gastos da empresa, a taxa é só descontada da entrada.
  const recebido = v => totalProdutos(v) + (v.frete_por === "cliente" ? Number(v.frete) : 0) - (pessoal ? Number(v.taxa_valor || 0) : 0);
  const entradas = Array(12).fill(0), saidas = Array(12).fill(0);
  for (const v of vendas) entradas[v.data.slice(5, 7) - 1] += recebido(v);
  for (const c of pagas) saidas[c.pago_em.slice(5, 7) - 1] += Number(c.valor);
  const i = mes - 1, maximo = Math.max(1, ...entradas, ...saidas);
  const mm = `${ano}-${String(mes).padStart(2, "0")}`;
  const extrato = [
    ...vendas.filter(v => v.data.startsWith(mm)).map(v => ({ data: v.data, nome: v.cliente_nome, valor: recebido(v) })),
    ...pagas.filter(c => c.pago_em.startsWith(mm)).map(c => ({ data: c.pago_em, nome: c.descricao, valor: -Number(c.valor) })),
  ].sort((a, b) => b.data.localeCompare(a.data));
  const anos = Object.fromEntries([...new Set([...db.vendas.map(v => v.data.slice(0, 4)), String(ano)])].sort().map(a => [a, a]));

  main.innerHTML = `<div class="topo"><h1>Caixa</h1><div class="filtros">
      ${seletor("natureza", "Saídas de", NATUREZAS, filtro.natureza)}
      ${seletor("mes", "Mês", Object.fromEntries(MESES.map((n, k) => [k + 1, n])), mes)}
      ${seletor("ano", "Ano", anos, ano)}</div></div>
    <p class="aviso">O saldo considera só o que está lançado em Contas. Compra de mercadoria que não for lançada lá não aparece aqui.</p>
    ${ano < 2026 ? `<p class="aviso">As contas trazidas da planilha começam em 2026. Antes disso o saldo mostra só as vendas.</p>` : ""}
    <div class="grade">
      <div class="cartao"><small>Entrou em ${MESES[i]}</small><strong>${reais(entradas[i])}</strong><em>vendas e entregas cobradas${pessoal ? ", sem a taxa do cartão" : ""}</em></div>
      <div class="cartao"><small>Saiu em ${MESES[i]}</small><strong>${reais(saidas[i])}</strong><em>${pessoal ? "contas pagas: pessoal" : `contas, entregas e taxas: ${NATUREZAS[filtro.natureza].toLowerCase()}`}</em></div>
      <div class="cartao"><small>Saldo de ${MESES[i]}</small><strong>${reais(entradas[i] - saidas[i])}</strong><em>${entradas[i] >= saidas[i] ? "▲ sobrou" : "▼ faltou"}</em></div>
    </div>
    <div class="grade">
      <div><div class="cartao" style="margin-bottom:12px"><h2>Para onde foi em ${MESES[i]}</h2>${ranking(pagas.filter(c => c.pago_em.startsWith(mm)), c => c.categoria, c => c.valor, 20)}</div>
        ${cartaoTaxas(cobradas, mm, `em ${MESES[i]}`)}</div>
      <div class="cartao coluna"><h2>Extrato de ${MESES[i]}</h2><div class="extrato" tabindex="0"><table>${extrato.map(x => `<tr><td>${dataBR(x.data).slice(0, 5)}</td><td>${esc(x.nome)}</td><td class="n">${x.valor < 0 ? "− " : "+ "}${reais(Math.abs(x.valor))}</td></tr>`).join("") || "<tr><td>Sem movimento.</td></tr>"}</table></div></div>
    </div>

    <h2 class="do-ano">O ano de ${ano}</h2>
    <div class="grade">
      <div class="cartao"><small>Entrou no ano</small><strong>${reais(soma(entradas, x => x))}</strong></div>
      <div class="cartao"><small>Saiu no ano</small><strong>${reais(soma(saidas, x => x))}</strong></div>
      <div class="cartao"><small>Saldo do ano</small><strong>${reais(soma(entradas, x => x) - soma(saidas, x => x))}</strong><em>${soma(entradas, x => x) >= soma(saidas, x => x) ? "▲ sobrou" : "▼ faltou"}</em></div>
    </div>
    <div class="cartao" style="margin-bottom:12px"><h2>Entradas e saídas em ${ano}</h2>
      <div class="legenda"><span><i style="background:var(--serie2)"></i>Entradas</span><span><i style="background:var(--serie1)"></i>Saídas</span></div>
      <div class="colunas">${MESES.map((n, k) => `<div class="mes" tabindex="0" data-dica="${n}: entrou ${reais(entradas[k])}, saiu ${reais(saidas[k])}, saldo ${reais(entradas[k] - saidas[k])}">
        <span style="background:var(--serie2);height:${Math.max(0, entradas[k] / maximo * 100)}%"></span>
        <span style="background:var(--serie1);height:${saidas[k] / maximo * 100}%"></span></div>`).join("")}</div>
      <div class="rotulos">${MESES.map(n => `<span>${n}</span>`).join("")}</div>
      <p class="dica" aria-live="polite">Toque em um mês para ver os valores.</p>
      <details><summary>Ver em tabela</summary><table><tr><th>Mês</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Saldo</th></tr>
        ${MESES.map((n, k) => `<tr><td>${n}</td><td class="n">${reais(entradas[k])}</td><td class="n">${reais(saidas[k])}</td><td class="n">${reais(entradas[k] - saidas[k])}</td></tr>`).join("")}</table></details>
    </div>
    <div class="grade">
      <div class="cartao"><h2>Para onde foi em ${ano}</h2>${ranking(pagas, c => c.categoria, c => c.valor, 20)}</div>
      ${cartaoTaxas(cobradas, `${ano}-`, `em ${ano}`)}
    </div>`;

  for (const s of main.querySelectorAll(".topo select"))
    s.onchange = () => { filtro[s.id] = s.id === "natureza" ? s.value : Number(s.value); desenhar(); };
  for (const m of main.querySelectorAll(".mes"))
    m.onmouseenter = m.onfocus = m.onclick = () => { main.querySelector(".dica").textContent = m.dataset.dica; };
}

// A barra fixa de cada tela fica logo abaixo do menu, que muda de altura conforme a largura.
function alturaMenu() {
  const menu = document.querySelector("header");
  if (menu) document.documentElement.style.setProperty("--altura-menu", `${menu.offsetHeight}px`);
}
addEventListener("resize", alturaMenu);

async function iniciar() {
  if (!window.Dados) { app.innerHTML = `<div class="login"><form><img src="logo.jpg" alt="APS"><p>O sistema ainda está sendo configurado.</p></form></div>`; return; }
  try {
    if (!await Dados.sessao()) return telaLogin();
    app.innerHTML = `<main><p>Carregando…</p></main>`;
    db = await Dados.carregar();
    desenhar();
  } catch (erro) { app.innerHTML = `<main><p role="alert">Não foi possível carregar: ${esc(erro.message)}</p></main>`; }
}

window.onhashchange = () => { for (const j of document.querySelectorAll("dialog")) { j.close(); j.remove(); } if (db) desenhar(); };
iniciar();
