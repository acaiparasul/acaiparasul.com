// Ficha de custo por produto. Usa as funções comuns de app.js.
const acharInsumo = nome => db.insumos?.find(i => i.nome.toLowerCase() === nome.trim().toLowerCase());
const centavos = n => Math.round(n * 100) / 100;

function custoDaFicha(ficha, preco) {
  const itens = soma(ficha.itens, i => i.qtd * (acharInsumo(i.nome)?.preco || 0));
  return centavos(itens + preco * (Number(ficha.imposto || 0) + Number(ficha.vendedor || 0)) / 100);
}

// Quem tem ficha usa o custo calculado com os preços de hoje.
function aplicarFichas() {
  if (!db.insumos) return;
  for (const p of db.produtos) if (p.ficha) p.custo = custoDaFicha(p.ficha, Number(p.preco));
}

function formCusto(p) {
  if (!db.insumos) return avisar("Falta rodar o código das fichas de custo no Supabase.");
  const num = v => String(v ?? "").replace(".", ",");
  const comFicha = db.produtos.filter(x => x.ficha && x.id !== p.id).sort((a, b) => chaveProduto(a).localeCompare(chaveProduto(b)));
  const corpo = `
    <p><b>${esc(chaveProduto(p))}</b></p>
    ${comFicha.length ? `<label>Começar copiando a ficha de<select id="copiar"><option value="">—</option>${comFicha.map(x => `<option value="${x.id}">${esc(chaveProduto(x))}</option>`).join("")}</select></label>` : ""}
    <datalist id="insumos">${db.insumos.map(i => `<option value="${esc(i.nome)}">`).join("")}</datalist>
    <div class="ficha"><div class="insumo cab"><span>Item</span><span>Quantidade</span><span>Unidade</span><span>Preço da unidade</span><span class="n">Custo</span><span></span></div>
      <div id="linhas"></div></div>
    <div><button type="button" id="mais-item">+ Adicionar item</button></div>
    <p><small>O preço de um item vale para todas as fichas que usam esse item.</small></p>
    <div class="duas">
      ${campo("Imposto (% da venda)", "imposto", num(p.ficha?.imposto ?? 0), 'inputmode="decimal"')}
      ${campo("Vendedor (% da venda)", "vendedor", num(p.ficha?.vendedor ?? 0), 'inputmode="decimal"')}
      ${campo("Preço de venda (R$)", "preco", num(p.preco), 'inputmode="decimal" required')}
    </div>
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
    const linhas = ler().filter(l => l.nome);
    if (!linhas.length) throw new Error("adicione ao menos um item");
    const precos = new Map(linhas.map(l => {
      const nome = acharInsumo(l.nome)?.nome || l.nome;
      return [nome, { nome, unidade: l.unidade || "un", preco: l.preco }];
    }));
    const ficha = { itens: linhas.map(l => ({ nome: acharInsumo(l.nome)?.nome || l.nome, qtd: l.qtd })),
      imposto: numero(form.imposto.value), vendedor: numero(form.vendedor.value) };
    const preco = numero(form.preco.value);
    await Dados.salvarFicha(p.id, { preco, ficha, custo: resultado().custo }, [...precos.values()]);
    return () => avisar("Custo salvo.");
  });

  const $ = s => form.querySelector(s);
  const ler = () => [...$("#linhas").children].map(l => {
    const [nome, qtd, unidade, preco] = l.querySelectorAll("input");
    return { nome: nome.value.trim(), qtd: numero(qtd.value), unidade: unidade.value.trim(), preco: numero(preco.value) };
  });
  const resultado = () => {
    const itens = soma(ler(), l => l.qtd * l.preco);
    const taxas = (numero(form.imposto.value) + numero(form.vendedor.value)) / 100;
    const preco = numero(form.preco.value);
    return { itens, taxas, preco, custo: centavos(itens + preco * taxas) };
  };
  const calcular = () => {
    const { itens, taxas, preco, custo } = resultado();
    for (const l of $("#linhas").children) {
      const [, qtd, , unit] = l.querySelectorAll("input");
      l.querySelector(".n").textContent = reais(numero(qtd.value) * numero(unit.value));
    }
    const lucro = preco - custo;
    $("#r-custo").textContent = reais(custo);
    $("#r-lucro").textContent = reais(lucro);
    $("#r-lucro").classList.toggle("atraso", lucro < 0);
    $("#r-margem").textContent = preco ? `${Math.round(lucro / preco * 100)}%` : "—";
    const parte = preco ? Math.min(100, custo / preco * 100) : 100;
    $("#b-custo").style.width = `${parte}%`;
    $("#b-lucro").style.width = `${100 - parte}%`;
    const livre = 1 - taxas - numero($("#alvo").value) / 100;
    $("#sugerido").textContent = livre > 0 ? reais(itens / livre) : "—";
    $("#usar").dataset.preco = livre > 0 ? centavos(itens / livre) : "";
    const regua = $("#regua");
    regua.max = Math.ceil(Math.max(preco, itens * 4, 10));
    regua.value = preco;
  };
  const linha = (i = {}) => {
    const cadastro = i.nome ? acharInsumo(i.nome) : null;
    const l = document.createElement("div");
    l.className = "insumo";
    l.innerHTML = `<input list="insumos" aria-label="Item" placeholder="Item" value="${esc(i.nome)}">
      <input inputmode="decimal" aria-label="Quantidade" value="${num(i.qtd ?? 1)}">
      <input aria-label="Unidade" value="${esc(cadastro?.unidade || "un")}">
      <input inputmode="decimal" aria-label="Preço da unidade" value="${num(cadastro ? Number(cadastro.preco) : "")}">
      <span class="n"></span><button type="button" class="leve" aria-label="Remover item">✕</button>`;
    const [nome, , unidade, preco] = l.querySelectorAll("input");
    // Item já conhecido traz a unidade e o preço.
    nome.onchange = () => { const c = acharInsumo(nome.value); if (c) { unidade.value = c.unidade; preco.value = num(Number(c.preco)); calcular(); } };
    l.querySelector("button").onclick = () => { l.remove(); calcular(); };
    $("#linhas").append(l);
  };

  (p.ficha?.itens?.length ? p.ficha.itens : [{}]).forEach(linha);
  form.oninput = calcular;
  $("#mais-item").onclick = () => { linha(); calcular(); $("#linhas").lastChild.querySelector("input").focus(); };
  $("#regua").oninput = e => { form.preco.value = num(Number(e.target.value)); };
  $("#usar").onclick = e => { if (e.target.dataset.preco) { form.preco.value = num(Number(e.target.dataset.preco)); calcular(); } };
  const copiar = $("#copiar");
  if (copiar) copiar.onchange = () => {
    const origem = db.produtos.find(x => x.id === Number(copiar.value));
    if (!origem) return;
    $("#linhas").innerHTML = "";
    origem.ficha.itens.forEach(linha);
    form.imposto.value = num(origem.ficha.imposto);
    form.vendedor.value = num(origem.ficha.vendedor);
    calcular();
  };
  calcular();
}
