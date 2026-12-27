// Ficha de custo por produto, como na planilha: item, quantidade e valor.
// Usa as funções comuns de app.js.
const centavos = n => Math.round(n * 100) / 100;
const decimal = v => String(v ?? "").replace(".", ",");
const emReais = v => v === "" || v == null ? "" : Number(v).toFixed(2).replace(".", ",");

// Fichas salvas no formato antigo viram linhas com valor.
function linhasDaFicha(ficha, preco) {
  const linhas = (ficha?.itens || []).map(i => {
    if (i.valor !== undefined) return i;
    const c = db.insumos?.find(x => x.nome.toLowerCase() === i.nome.toLowerCase());
    return { nome: i.nome, qtd: `${decimal(i.qtd)} ${c?.unidade || ""}`.trim(), valor: centavos(i.qtd * (c?.preco || 0)) };
  });
  for (const [campo, nome] of [["imposto", "Imposto"], ["vendedor", "Vendedor"]])
    if (Number(ficha?.[campo])) linhas.push({ nome, qtd: `${decimal(ficha[campo])}%`, valor: centavos(preco * ficha[campo] / 100) });
  return linhas;
}

// Quem tem ficha usa a soma dela como custo.
function aplicarFichas() {
  for (const p of db.produtos) if (p.ficha) p.custo = centavos(soma(linhasDaFicha(p.ficha, Number(p.preco)), i => i.valor));
}

function formCusto(p) {
  const comFicha = db.produtos.filter(x => x.ficha && x.id !== p.id).sort((a, b) => chaveProduto(a).localeCompare(chaveProduto(b)));
  const corpo = `
    <p><b>${esc(chaveProduto(p))}</b></p>
    ${comFicha.length ? `<label>Começar copiando a ficha de<select id="copiar"><option value="">—</option>${comFicha.map(x => `<option value="${x.id}">${esc(chaveProduto(x))}</option>`).join("")}</select></label>` : ""}
    <div class="ficha"><div class="insumo cab"><span>Item</span><span>Quantidade</span><span>Valor (R$)</span><span></span></div>
      <div id="linhas"></div></div>
    <div><button type="button" id="mais-item">+ Adicionar item</button></div>
    ${campo("Preço de venda (R$)", "preco", decimal(p.preco), 'inputmode="decimal" required')}
    <input type="range" id="regua" min="0" step="0.1" aria-label="Ajustar preço de venda">
    <div class="resumo" aria-live="polite">
      <div><small>Custo</small><strong id="r-custo"></strong></div>
      <div><small>Lucro por unidade</small><strong id="r-lucro"></strong></div>
      <div><small>Margem</small><strong id="r-margem"></strong></div>
    </div>
    <div class="partes" aria-hidden="true"><i id="b-custo"></i><i id="b-lucro"></i></div>
    <p><small>Na barra, vinho é o custo e dourado é o lucro.</small></p>
    <div class="sugestao"><label>Quero uma margem de (%)<input id="alvo" inputmode="decimal" value="50"></label>
      <p>Preço sugerido: <b id="sugerido"></b> <button type="button" id="usar">Usar este preço</button></p></div>`;

  const form = abrirJanela("Custo do produto", corpo, async () => {
    const itens = ler().filter(l => l.nome);
    if (!itens.length) throw new Error("adicione ao menos um item");
    await Dados.salvarFicha(p.id, { preco: numero(form.preco.value), ficha: { itens }, custo: centavos(soma(itens, l => l.valor)) });
    return () => avisar("Custo salvo.");
  });

  const $ = s => form.querySelector(s);
  const ler = () => [...$("#linhas").children].map(l => {
    const [nome, qtd, valor] = l.querySelectorAll("input");
    return { nome: nome.value.trim(), qtd: qtd.value.trim(), valor: numero(valor.value) };
  });
  const calcular = () => {
    const custo = centavos(soma(ler(), l => l.valor));
    const preco = numero(form.preco.value);
    const lucro = preco - custo;
    $("#r-custo").textContent = reais(custo);
    $("#r-lucro").textContent = reais(lucro);
    $("#r-lucro").classList.toggle("atraso", lucro < 0);
    $("#r-margem").textContent = preco ? `${Math.round(lucro / preco * 100)}%` : "—";
    const parte = preco ? Math.min(100, custo / preco * 100) : 100;
    $("#b-custo").style.width = `${parte}%`;
    $("#b-lucro").style.width = `${100 - parte}%`;
    const livre = 1 - numero($("#alvo").value) / 100;
    const sugerido = livre > 0 ? centavos(custo / livre) : "";
    $("#sugerido").textContent = sugerido === "" ? "—" : reais(sugerido);
    $("#usar").dataset.preco = sugerido;
    const regua = $("#regua");
    regua.max = Math.ceil(Math.max(preco, custo * 4, 10));
    regua.value = preco;
  };
  const linha = (i = {}) => {
    const l = document.createElement("div");
    l.className = "insumo";
    l.innerHTML = `<input aria-label="Item" placeholder="Item" value="${esc(i.nome)}">
      <input aria-label="Quantidade" placeholder="Qtd." value="${esc(i.qtd)}">
      <input inputmode="decimal" aria-label="Valor em reais" placeholder="R$" value="${emReais(i.valor)}">
      <button type="button" class="leve" aria-label="Remover item">✕</button>`;
    l.querySelector("button").onclick = () => { l.remove(); calcular(); };
    $("#linhas").append(l);
  };
  const preencher = itens => { $("#linhas").innerHTML = ""; (itens.length ? itens : [{}]).forEach(linha); };

  preencher(linhasDaFicha(p.ficha, Number(p.preco)));
  form.oninput = calcular;
  $("#mais-item").onclick = () => { linha(); calcular(); $("#linhas").lastChild.querySelector("input").focus(); };
  $("#regua").oninput = e => { form.preco.value = decimal(Number(e.target.value)); };
  $("#usar").onclick = e => { if (e.target.dataset.preco) { form.preco.value = decimal(Number(e.target.dataset.preco)); calcular(); } };
  const copiar = $("#copiar");
  if (copiar) copiar.onchange = () => {
    const origem = db.produtos.find(x => x.id === Number(copiar.value));
    if (!origem) return;
    preencher(linhasDaFicha(origem.ficha, Number(origem.preco)));
    calcular();
  };
  calcular();
}
