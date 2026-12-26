const app = document.getElementById("app");
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const reais = n => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = d => d.split("-").reverse().join("/");
const hoje = () => new Date().toLocaleDateString("sv-SE");
const soma = (lista, f) => lista.reduce((t, x) => t + Number(f(x) || 0), 0);
const totalVenda = v => soma(v.itens, i => i.valor_total);
const numero = s => Number(String(s).replace(",", ".")) || 0;
const chaveProduto = p => [p.nome, p.tamanho, p.tipo].filter(Boolean).join(" · ");

let db = null;
let rascunho = null; // venda sendo corrigida
const filtro = { ano: Number(hoje().slice(0, 4)), mes: Number(hoje().slice(5, 7)), busca: "", buscaCliente: "", buscaProduto: "" };

function avisar(texto) {
  document.getElementById("toast")?.remove();
  const t = Object.assign(document.createElement("div"), { id: "toast", textContent: texto });
  t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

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

const PAGINAS = { painel: "Painel", venda: "Nova venda", vendas: "Vendas", contas: "Contas", caixa: "Caixa", metas: "Metas", prospeccao: "Prospecção", clientes: "Clientes", produtos: "Produtos" };

function desenhar() {
  const pagina = PAGINAS[location.hash.slice(1)] ? location.hash.slice(1) : "painel";
  app.innerHTML = `<header><img src="logo.jpg" alt=""><b>APS</b>
    <nav>${Object.entries(PAGINAS).map(([k, n]) => `<a href="#${k}" class="${k === pagina ? "ativo" : ""}">${n}</a>`).join("")}</nav>
    ${Dados.demo ? "" : `<button id="sair">Sair</button>`}</header><main></main>`;
  const sair = app.querySelector("#sair");
  if (sair) sair.onclick = async () => { await Dados.sair(); db = null; telaLogin(); };
  const main = app.querySelector("main");
  ({ painel, venda: novaVenda, vendas: listaVendas, contas: listaContas, caixa: telaCaixa, metas: telaMetas, prospeccao: telaProspeccao, clientes: listaClientes, produtos: listaProdutos })[pagina](main);
  if (Dados.demo) main.insertAdjacentHTML("afterbegin", `<p class="aviso">Modo demonstração: dados da planilha, neste computador. Nada é gravado.</p>`);
}

/* ---------- painel ---------- */
function ranking(vendasOuItens, nome, valor, limite = 6) {
  const t = new Map();
  for (const x of vendasOuItens) t.set(nome(x), (t.get(nome(x)) || 0) + Number(valor(x) || 0));
  const lista = [...t].sort((a, b) => b[1] - a[1]).slice(0, limite);
  const maior = lista[0]?.[1] || 1;
  return lista.map(([n, v]) => `<div class="barra"><span title="${esc(n)}">${esc(n)}</span><span>${reais(v)}</span>
    <div><i style="width:${Math.max(0, v / maior * 100)}%"></i></div></div>`).join("") || "<p>Sem vendas no período.</p>";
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
  const maximo = Math.max(1, ...atual, ...antes);

  main.innerHTML = `<div class="topo"><h1>Painel</h1><div class="filtros">
      <select id="mes" aria-label="Mês">${MESES.map((n, i) => `<option value="${i + 1}" ${i + 1 === mes ? "selected" : ""}>${n}</option>`).join("")}</select>
      <select id="ano" aria-label="Ano">${anos.map(a => `<option ${a === ano ? "selected" : ""}>${a}</option>`).join("")}</select>
      <button class="principal" id="nova">+ Nova venda</button></div></div>
    <div class="grade">
      <div class="cartao"><small>Faturamento do mês</small><strong>${reais(fatMes)}</strong><em>${variacao(fatMes, soma(vmAntes, totalVenda))}</em></div>
      <div class="cartao"><small>Faturamento no ano</small><strong>${reais(acumulado(ano))}</strong><em>${variacao(acumulado(ano), acumulado(ano - 1))}</em></div>
      <div class="cartao"><small>Vendas no mês</small><strong>${vm.length}</strong><em>${variacao(vm.length, vmAntes.length)}</em></div>
      <div class="cartao"><small>Ticket médio no mês</small><strong>${reais(vm.length ? fatMes / vm.length : 0)}</strong><em>por venda</em></div>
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
    <div class="grade">
      <div class="cartao"><h2>Produtos em ${ano}</h2>${ranking(doAno(ano).flatMap(v => v.itens), i => [i.produto_nome, i.tamanho].filter(Boolean).join(" · "), i => i.valor_total)}</div>
      <div class="cartao"><h2>Clientes em ${ano}</h2>${ranking(doAno(ano), v => v.cliente_nome, totalVenda)}</div>
      <div class="cartao"><h2>Pagamentos em ${ano}</h2>${ranking(doAno(ano), v => v.forma_pagamento || "Não informado", totalVenda)}</div>
    </div>`;

  main.querySelector("#mes").onchange = e => { filtro.mes = Number(e.target.value); desenhar(); };
  main.querySelector("#ano").onchange = e => { filtro.ano = Number(e.target.value); desenhar(); };
  main.querySelector("#nova").onclick = () => { location.hash = "venda"; };
  for (const m of main.querySelectorAll(".mes"))
    m.onmouseenter = m.onfocus = m.onclick = () => { main.querySelector(".dica").textContent = m.dataset.dica; };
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
function novaVenda(main) {
  const origem = rascunho;
  const produtos = db.produtos.filter(p => p.ativo);
  const formas = ["Pix", "Dinheiro", "Cartão de Débito", "Cartão de Crédito", "Boleto", "Cortesia"];
  const bandeiras = [...new Set(db.taxas.filter(t => t.forma.startsWith("Cartão")).map(t => t.bandeira).filter(Boolean))];
  const opcoes = (lista, atual) => lista.map(x => `<option ${x === atual ? "selected" : ""}>${esc(x)}</option>`).join("");

  main.innerHTML = `<div class="topo"><h1>${origem ? "Corrigir venda" : "Nova venda"}</h1></div>
    <form class="cartao form">
      <div class="duas">
        <label>Cliente<input name="cliente" list="clientes" required autocomplete="off" value="${esc(origem?.cliente_nome)}"></label>
        <label>Data<input name="data" type="date" required value="${origem?.data || hoje()}"></label>
      </div>
      <datalist id="clientes">${db.clientes.map(c => `<option value="${esc(c.nome)}" label="${esc(c.codigo || "")}">`).join("")}</datalist>
      <datalist id="produtos">${produtos.map(p => `<option value="${esc(chaveProduto(p))}">`).join("")}</datalist>
      <div id="itens" class="form"></div>
      <div><button type="button" id="mais">+ Outro produto</button></div>
      <div class="duas">
        <label>Pagamento<select name="forma">${opcoes(formas, origem?.forma_pagamento || "Pix")}</select></label>
        <label>Bandeira<select name="bandeira"><option value="">—</option>${opcoes(bandeiras, origem?.bandeira)}</select></label>
        <label>Frete (Uber/99)<input name="frete" inputmode="decimal" value="${origem?.frete || ""}"></label>
      </div>
      <div class="total"><span id="taxa"></span><strong id="total" aria-live="polite"></strong></div>
      <button class="principal">Salvar venda</button>
    </form>`;

  const form = main.querySelector("form");
  const itens = main.querySelector("#itens");
  const taxa = () => {
    const forma = form.forma.value;
    const t = db.taxas.find(x => x.forma === forma && x.bandeira === form.bandeira.value)
      || db.taxas.find(x => x.forma === forma);
    return forma.startsWith("Cartão") && t ? Number(t.taxa) : 0;
  };
  const lerItens = () => [...itens.children].map(l => {
    const [p, q, u] = l.querySelectorAll("input");
    const cadastro = produtos.find(x => chaveProduto(x) === p.value);
    const quantidade = numero(q.value), unitario = numero(u.value);
    return { produto: cadastro?.nome || p.value.trim(), tipo: cadastro?.tipo || l.dataset.tipo || "",
      tamanho: cadastro?.tamanho || l.dataset.tamanho || "", quantidade, unitario,
      total: Math.round(quantidade * unitario * 100) / 100 };
  });
  const somar = () => {
    const total = soma(lerItens(), i => i.total);
    main.querySelector("#total").textContent = reais(total);
    main.querySelector("#taxa").textContent = taxa() ? `Taxa do cartão: ${reais(total * taxa())}` : "Total da venda";
  };
  const linha = (i = {}) => {
    const l = document.createElement("div");
    l.className = "item";
    l.dataset.tipo = i.tipo || "";
    l.dataset.tamanho = i.tamanho || "";
    const nome = i.produto_nome ? chaveProduto({ nome: i.produto_nome, tamanho: i.tamanho, tipo: i.tipo }) : "";
    l.innerHTML = `<label>Produto<input list="produtos" required autocomplete="off" value="${esc(nome)}"></label>
      <label>Qtd.<input inputmode="decimal" required value="${i.quantidade ?? 1}"></label>
      <label>Preço un.<input inputmode="decimal" required value="${i.valor_unitario ?? ""}"></label>
      <button type="button" class="leve" aria-label="Remover produto">✕</button>`;
    const [p, , u] = l.querySelectorAll("input");
    p.onchange = () => { const c = produtos.find(x => chaveProduto(x) === p.value); if (c) u.value = c.preco; somar(); };
    l.querySelector("button").onclick = () => { if (itens.children.length > 1) { l.remove(); somar(); } };
    itens.append(l);
  };
  (origem?.itens || [{}]).forEach(linha);
  somar();
  form.oninput = somar;
  main.querySelector("#mais").onclick = () => { linha(); itens.lastChild.querySelector("input").focus(); };

  form.onsubmit = async e => {
    e.preventDefault();
    const botao = form.querySelector(".principal");
    botao.disabled = true;
    const lista = lerItens();
    try {
      await Dados.salvarVenda({
        data: form.data.value, cliente: form.cliente.value.trim(), forma: form.forma.value,
        bandeira: form.bandeira.value || null, frete: numero(form.frete.value),
        taxa_valor: Math.round(soma(lista, i => i.total) * taxa() * 100) / 100, itens: lista,
      });
      if (origem) await Dados.cancelarVenda(origem.id);
      rascunho = null;
      db = await Dados.carregar();
      location.hash = "vendas";
      avisar("Venda salva.");
    } catch (erro) { botao.disabled = false; avisar(`Não salvou: ${erro.message}`); }
  };
}

/* ---------- listas ---------- */
function comBusca(main, titulo, chave, montar, extra = "") {
  main.innerHTML = `<div class="topo"><h1>${titulo}</h1><div class="filtros">
    <input type="search" placeholder="Buscar" aria-label="Buscar" value="${esc(filtro[chave])}">${extra}</div></div>
    <div class="cartao rolagem"></div>`;
  const area = main.querySelector(".rolagem");
  const busca = main.querySelector("input[type=search]");
  busca.oninput = () => { filtro[chave] = busca.value; montar(area, busca.value.toLowerCase()); };
  montar(area, filtro[chave].toLowerCase());
}

function listaVendas(main) {
  comBusca(main, "Vendas", "busca", (area, termo) => {
    const lista = db.vendas
      .filter(v => !termo || `${v.cliente_nome} ${dataBR(v.data)} ${v.itens.map(i => i.produto_nome).join(" ")}`.toLowerCase().includes(termo))
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
    area.innerHTML = `<table><tr><th>Data</th><th>Cliente e produtos</th><th class="n">Total</th><th></th></tr>
      ${lista.slice(0, 100).map(v => `<tr class="${v.cancelada ? "cancelada" : ""}"><td>${dataBR(v.data)}</td>
        <td><b>${esc(v.cliente_nome)}</b><br><small>${v.itens.map(i => esc(`${Number(i.quantidade)}× ${i.produto_nome} ${i.tamanho}`)).join(", ")}</small></td>
        <td class="n">${reais(totalVenda(v))}<br><small>${esc(v.forma_pagamento)}</small></td>
        <td class="n">${v.cancelada ? "" : `<button class="leve" data-corrigir="${v.id}">Corrigir</button><button class="leve" data-cancelar="${v.id}">Cancelar</button>`}</td></tr>`).join("")}
      </table>${lista.length > 100 ? `<p><small>Mostrando as 100 mais recentes de ${lista.length}. Use a busca.</small></p>` : ""}`;
    for (const b of area.querySelectorAll("[data-corrigir]"))
      b.onclick = () => { rascunho = db.vendas.find(v => v.id === Number(b.dataset.corrigir)); location.hash = "venda"; };
    for (const b of area.querySelectorAll("[data-cancelar]"))
      b.onclick = async () => {
        if (!confirm("Cancelar esta venda? Ela sai dos totais.")) return;
        try { await Dados.cancelarVenda(Number(b.dataset.cancelar)); db = await Dados.carregar(); desenhar(); }
        catch (erro) { avisar(`Não cancelou: ${erro.message}`); }
      };
  });
}

function listaClientes(main) {
  const resumo = new Map();
  for (const v of db.vendas.filter(v => !v.cancelada)) {
    const r = resumo.get(v.cliente_id) || { total: 0, vezes: 0, ultima: "" };
    r.total += totalVenda(v); r.vezes++; if (v.data > r.ultima) r.ultima = v.data;
    resumo.set(v.cliente_id, r);
  }
  comBusca(main, "Clientes", "buscaCliente", (area, termo) => {
    const lista = db.clientes.filter(c => `${c.nome} ${c.codigo || ""}`.toLowerCase().includes(termo))
      .sort((a, b) => (resumo.get(b.id)?.total || 0) - (resumo.get(a.id)?.total || 0));
    area.innerHTML = `<table><tr><th>Código</th><th>Cliente</th><th>Última compra</th><th class="n">Compras</th><th class="n">Total</th><th></th></tr>
      ${lista.slice(0, 100).map(c => { const r = resumo.get(c.id); return `<tr><td>${esc(c.codigo || "—")}</td><td><b>${esc(c.nome)}</b><br><small>${esc(c.contato)}</small></td>
        <td>${r ? dataBR(r.ultima) : "—"}</td><td class="n">${r?.vezes || 0}</td><td class="n">${reais(r?.total)}</td>
        <td class="n"><button class="leve" data-id="${c.id}">Editar</button></td></tr>`; }).join("")}</table>
      ${lista.length > 100 ? `<p><small>Mostrando 100 de ${lista.length}. Use a busca.</small></p>` : ""}`;
    for (const b of area.querySelectorAll("[data-id]"))
      b.onclick = async () => {
        const c = db.clientes.find(x => x.id === Number(b.dataset.id));
        const nome = prompt("Nome do cliente", c.nome);
        if (!nome?.trim()) return;
        const contato = prompt("Telefone ou contato", c.contato || "");
        try { await Dados.salvarCliente({ ...c, nome: nome.trim(), contato: contato ?? c.contato }); db = await Dados.carregar(); desenhar(); }
        catch (erro) { avisar(`Não salvou: ${erro.message}`); }
      };
  }, `<button class="principal" id="novo-cliente">+ Cliente</button>`);
  main.querySelector("#novo-cliente").onclick = async () => {
    const nome = prompt("Nome do novo cliente")?.trim();
    if (!nome) return;
    const igual = db.clientes.find(c => c.nome.toLowerCase() === nome.toLowerCase());
    if (igual) return avisar(`Já existe: ${igual.nome}, código ${igual.codigo || "sem código"}.`);
    const contato = prompt("Telefone ou contato (pode deixar em branco)", "");
    if (contato === null) return;
    try {
      const novo = await Dados.salvarCliente({ nome, contato: contato.trim() || null });
      db = await Dados.carregar();
      filtro.buscaCliente = novo.codigo || nome;
      desenhar();
      avisar(`Cliente cadastrado com o código ${novo.codigo}.`);
    } catch (erro) { avisar(`Não salvou: ${erro.message}`); }
  };
}

function listaProdutos(main) {
  comBusca(main, "Produtos", "buscaProduto", (area, termo) => {
    const lista = db.produtos.filter(p => chaveProduto(p).toLowerCase().includes(termo))
      .sort((a, b) => chaveProduto(a).localeCompare(chaveProduto(b)));
    area.innerHTML = `<table><tr><th>Produto</th><th>Tamanho</th><th>Tipo</th><th class="n">Preço</th><th class="n">Custo</th><th class="n">Margem</th><th></th></tr>
      ${lista.map(p => `<tr><td>${esc(p.nome)}${p.ativo ? "" : " <small>(inativo)</small>"}</td><td>${esc(p.tamanho)}</td><td>${esc(p.tipo)}</td>
        <td class="n">${reais(Number(p.preco))}</td><td class="n">${p.custo == null ? "—" : reais(Number(p.custo))}</td>
        <td class="n">${p.custo == null || !Number(p.preco) ? "—" : `${Math.round((1 - p.custo / p.preco) * 100)}%`}</td>
        <td class="n"><button class="leve" data-preco="${p.id}">Preço</button><button class="leve" data-custo="${p.id}">Custo</button>
        <button class="leve" data-ativo="${p.id}">${p.ativo ? "Desativar" : "Ativar"}</button></td></tr>`).join("")}</table>`;
    const gravar = async p => {
      try { await Dados.salvarProduto(p); db = await Dados.carregar(); desenhar(); }
      catch (erro) { avisar(`Não salvou: ${erro.message}`); }
    };
    const achar = id => db.produtos.find(x => x.id === Number(id));
    for (const b of area.querySelectorAll("[data-preco]"))
      b.onclick = () => { const p = achar(b.dataset.preco); const n = prompt(`Novo preço de ${chaveProduto(p)}`, p.preco);
        if (n !== null) gravar({ id: p.id, nome: p.nome, tipo: p.tipo, tamanho: p.tamanho, ativo: p.ativo, preco: numero(n) }); };
    for (const b of area.querySelectorAll("[data-custo]"))
      b.onclick = () => { const p = achar(b.dataset.custo); const n = prompt(`Custo de uma unidade de ${chaveProduto(p)}`, p.custo ?? "");
        if (n !== null && n.trim()) gravar({ id: p.id, nome: p.nome, tipo: p.tipo, tamanho: p.tamanho, ativo: p.ativo, preco: p.preco, custo: numero(n) }); };
    for (const b of area.querySelectorAll("[data-ativo]"))
      b.onclick = () => { const p = achar(b.dataset.ativo);
        gravar({ id: p.id, nome: p.nome, tipo: p.tipo, tamanho: p.tamanho, preco: p.preco, ativo: !p.ativo }); };
  }, `<button class="principal" id="novo">+ Produto</button>`);
  main.querySelector("#novo").onclick = async () => {
    const nome = prompt("Nome do produto")?.trim();
    if (!nome) return;
    const tamanho = prompt("Tamanho (ex.: 5L)", "") || "";
    const tipo = prompt("Tipo (ex.: Caixa, Pote, Copo)", "") || "";
    const preco = numero(prompt("Preço", "") || 0);
    try { await Dados.salvarProduto({ nome, tamanho, tipo, preco, ativo: true }); db = await Dados.carregar(); desenhar(); }
    catch (erro) { avisar(`Não salvou: ${erro.message}`); }
  };
}

/* ---------- financeiro ---------- */
const NATUREZAS = { PJ: "Empresa", PF: "Pessoal", "": "Tudo" };
filtro.natureza = "PJ";
filtro.situacao = "abertas";
const situacao = c => c.pago_em ? "Paga" : c.vencimento < hoje() ? "Atrasada" : "A vencer";
const daNatureza = c => !filtro.natureza || c.natureza === filtro.natureza;
const seletor = (id, rotulo, opcoes, atual) => `<select id="${id}" aria-label="${rotulo}">${Object.entries(opcoes)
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

function formConta(main, conta) {
  const categorias = [...new Set(db.contas.map(c => c.categoria))].sort();
  const caixa = main.querySelector("#form-conta");
  caixa.innerHTML = `<form class="cartao form" style="margin-bottom:12px"><h2>${conta ? "Editar conta" : "Nova conta"}</h2>
    <div class="duas">
      <label>Descrição<input name="descricao" required value="${esc(conta?.descricao)}"></label>
      <label>Valor<input name="valor" inputmode="decimal" required value="${conta?.valor ?? ""}"></label>
      <label>Vencimento<input name="vencimento" type="date" required value="${conta?.vencimento || hoje()}"></label>
      <label>Categoria<input name="categoria" list="categorias" value="${esc(conta?.categoria)}"></label>
      <label>De quem é<select name="natureza"><option value="PJ">Empresa</option><option value="PF" ${conta?.natureza === "PF" ? "selected" : ""}>Pessoal</option></select></label>
      <label>Tipo<select name="criterio"><option>Variável</option><option ${conta?.criterio === "Fixa" ? "selected" : ""}>Fixa</option></select></label>
      ${conta ? "" : `<label>Repetir por quantos meses<input name="meses" type="number" min="1" max="60" value="1"></label>
      <label>Já está paga?<select name="paga"><option value="">Não</option><option value="1">Sim, paguei hoje</option></select></label>`}
    </div>
    <datalist id="categorias">${categorias.map(c => `<option value="${esc(c)}">`).join("")}</datalist>
    <div class="filtros"><button class="principal">Salvar</button><button type="button" id="fechar">Fechar</button></div></form>`;
  const form = caixa.querySelector("form");
  caixa.querySelector("#fechar").onclick = () => { caixa.innerHTML = ""; };
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const base = { descricao: f.descricao.trim(), categoria: f.categoria.trim() || "Outros", natureza: f.natureza,
      criterio: f.criterio, valor: numero(f.valor), vencimento: f.vencimento };
    form.querySelector(".principal").disabled = true;
    gravarConta(() => conta ? Dados.salvarConta(conta.id, base)
      : Dados.incluirContas(Array.from({ length: Number(f.meses) || 1 }, (_, i) =>
        ({ ...base, vencimento: somarMeses(base.vencimento, i), pago_em: f.paga && !i ? hoje() : null }))));
  };
  form.descricao.focus();
}

function listaContas(main) {
  if (!db.contas) return semContas(main);
  const mm = `${filtro.ano}-${String(filtro.mes).padStart(2, "0")}`;
  const minhas = db.contas.filter(daNatureza);
  const atrasadas = minhas.filter(c => situacao(c) === "Atrasada");
  const doMes = minhas.filter(c => c.vencimento.startsWith(mm));
  const lista = (filtro.situacao === "abertas" ? minhas.filter(c => !c.pago_em && c.vencimento.slice(0, 7) <= mm)
    : filtro.situacao === "atrasadas" ? atrasadas : doMes).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const anos = Object.fromEntries([...new Set([...db.contas.map(c => c.vencimento.slice(0, 4)), String(filtro.ano)])].sort().map(a => [a, a]));

  main.innerHTML = `<div class="topo"><h1>Contas</h1><div class="filtros">
      ${seletor("natureza", "De quem", NATUREZAS, filtro.natureza)}
      ${seletor("situacao", "Mostrar", { abertas: "Em aberto", mes: "Todas do mês", atrasadas: "Só atrasadas" }, filtro.situacao)}
      ${seletor("mes", "Mês", Object.fromEntries(MESES.map((n, i) => [i + 1, n])), filtro.mes)}
      ${seletor("ano", "Ano", anos, filtro.ano)}
      <button class="principal" id="nova">+ Conta</button></div></div>
    <div id="form-conta"></div>
    <div class="grade">
      <div class="cartao"><small>Atrasadas</small><strong>${reais(soma(atrasadas, c => c.valor))}</strong><em>${atrasadas.length} conta(s)</em></div>
      <div class="cartao"><small>A vencer em ${MESES[filtro.mes - 1]}</small><strong>${reais(soma(doMes.filter(c => situacao(c) === "A vencer"), c => c.valor))}</strong></div>
      <div class="cartao"><small>Pagas de ${MESES[filtro.mes - 1]}</small><strong>${reais(soma(doMes.filter(c => c.pago_em), c => c.valor))}</strong></div>
    </div>
    ${db.contas.length ? "" : `<div class="cartao form" style="margin-bottom:12px"><h2>Trazer as contas da planilha</h2><p>Escolha o arquivo <b>financeiro.json</b>.</p><input type="file" id="arquivo" accept=".json" aria-label="Arquivo de contas"></div>`}
    <div class="cartao rolagem"><table><tr><th>Vence</th><th>Conta</th><th class="n">Valor</th><th></th></tr>
      ${lista.map(c => `<tr><td>${dataBR(c.vencimento)}</td>
        <td><b>${esc(c.descricao)}</b><br><small>${esc(c.categoria)} · ${NATUREZAS[c.natureza]} · <span class="${situacao(c) === "Atrasada" ? "atraso" : ""}">${situacao(c) === "Atrasada" ? "⚠ " : ""}${situacao(c)}${c.pago_em ? ` em ${dataBR(c.pago_em)}` : ""}</span></small></td>
        <td class="n">${reais(Number(c.valor))}</td>
        <td class="n"><button class="leve" data-pagar="${c.id}">${c.pago_em ? "Desfazer" : "Paguei"}</button><button class="leve" data-editar="${c.id}">Editar</button><button class="leve" data-excluir="${c.id}">Excluir</button></td></tr>`).join("")
        || `<tr><td colspan="4">Nenhuma conta aqui.</td></tr>`}</table></div>`;

  for (const s of main.querySelectorAll(".topo select"))
    s.onchange = () => { filtro[s.id] = ["mes", "ano"].includes(s.id) ? Number(s.value) : s.value; desenhar(); };
  main.querySelector("#nova").onclick = () => formConta(main);
  const arquivo = main.querySelector("#arquivo");
  if (arquivo) arquivo.onchange = e => gravarConta(async () => Dados.importarContas(JSON.parse(await e.target.files[0].text()).contas));
  const achar = id => db.contas.find(c => c.id === Number(id));
  for (const b of main.querySelectorAll("[data-pagar]"))
    b.onclick = () => { const c = achar(b.dataset.pagar); gravarConta(() => Dados.salvarConta(c.id, { pago_em: c.pago_em ? null : hoje() })); };
  for (const b of main.querySelectorAll("[data-editar]"))
    b.onclick = () => { formConta(main, achar(b.dataset.editar)); window.scrollTo(0, 0); };
  for (const b of main.querySelectorAll("[data-excluir]"))
    b.onclick = () => { const c = achar(b.dataset.excluir);
      if (confirm(`Excluir "${c.descricao}" de ${dataBR(c.vencimento)}? Não dá para desfazer.`)) gravarConta(() => Dados.excluirConta(c.id)); };
}

function telaCaixa(main) {
  if (!db.contas) return semContas(main);
  const { ano, mes } = filtro;
  const vendas = db.vendas.filter(v => !v.cancelada && v.data.startsWith(`${ano}-`));
  const pagas = db.contas.filter(c => daNatureza(c) && c.pago_em?.startsWith(`${ano}-`));
  const recebido = v => totalVenda(v) - Number(v.taxa_valor || 0);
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
      <div class="cartao"><small>Entrou em ${MESES[i]}</small><strong>${reais(entradas[i])}</strong><em>vendas, já sem a taxa do cartão</em></div>
      <div class="cartao"><small>Saiu em ${MESES[i]}</small><strong>${reais(saidas[i])}</strong><em>contas pagas: ${NATUREZAS[filtro.natureza].toLowerCase()}</em></div>
      <div class="cartao"><small>Saldo de ${MESES[i]}</small><strong>${reais(entradas[i] - saidas[i])}</strong><em>${entradas[i] >= saidas[i] ? "▲ sobrou" : "▼ faltou"}</em></div>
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
      <div class="cartao"><h2>Para onde foi em ${MESES[i]}</h2>${ranking(pagas.filter(c => c.pago_em.startsWith(mm)), c => c.categoria, c => c.valor, 8)}</div>
      <div class="cartao rolagem"><h2>Extrato de ${MESES[i]}</h2><table>${extrato.slice(0, 80).map(x => `<tr><td>${dataBR(x.data).slice(0, 5)}</td><td>${esc(x.nome)}</td><td class="n">${x.valor < 0 ? "− " : "+ "}${reais(Math.abs(x.valor))}</td></tr>`).join("") || "<tr><td>Sem movimento.</td></tr>"}</table>
        ${extrato.length > 80 ? `<p><small>Mostrando 80 de ${extrato.length} lançamentos.</small></p>` : ""}</div>
    </div>`;

  for (const s of main.querySelectorAll(".topo select"))
    s.onchange = () => { filtro[s.id] = s.id === "natureza" ? s.value : Number(s.value); desenhar(); };
  for (const m of main.querySelectorAll(".mes"))
    m.onmouseenter = m.onfocus = m.onclick = () => { main.querySelector(".dica").textContent = m.dataset.dica; };
}

async function iniciar() {
  if (!window.Dados) { app.innerHTML = `<div class="login"><form><img src="logo.jpg" alt="APS"><p>O sistema ainda está sendo configurado.</p></form></div>`; return; }
  try {
    if (!await Dados.sessao()) return telaLogin();
    app.innerHTML = `<main><p>Carregando…</p></main>`;
    db = await Dados.carregar();
    desenhar();
  } catch (erro) { app.innerHTML = `<main><p role="alert">Não foi possível carregar: ${esc(erro.message)}</p></main>`; }
}

window.onhashchange = () => { if (location.hash !== "#venda") rascunho = null; if (db) desenhar(); };
iniciar();
