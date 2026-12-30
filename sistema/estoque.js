// Estoque: a última contagem, mais lotes e entradas, menos as vendas feitas depois dela.
// O termômetro (só para produção própria) mostra para quantos dias o estoque dá.
const DIAS_PADRAO = 7;
const NIVEIS = {
  vermelho: ["Produzir já", 0], amarelo: ["Programar", 1], contar: ["Falta contar", 2], verde: ["Tranquilo", 3],
};
const qtd = n => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const chaveEstoque = (nome, tamanho, tipo) => chaveProduto({ nome, tamanho, tipo }).toLowerCase();
const somaDias = (data, dias) => { const d = new Date(`${data}T12:00`); d.setDate(d.getDate() + dias); return d.toLocaleDateString("sv-SE"); };

// Vale o que veio depois da contagem: em data posterior, ou no mesmo dia e registrado depois.
const depoisDe = (contagem, data, criado) => data > contagem.data || (data === contagem.data && (criado || "") > (contagem.criado_em || ""));

function calcularEstoque() {
  const vendidos = new Map(), lista = new Map();
  const juntar = (mapa, k, x) => mapa.get(k)?.push(x) ?? mapa.set(k, [x]);
  for (const v of db.vendas) if (!v.cancelada) for (const i of v.itens)
    juntar(vendidos, chaveEstoque(i.produto_nome, i.tamanho, i.tipo), { data: v.data, criado: v.criado_em, q: Number(i.quantidade) });
  const movimentos = new Map(), lotes = new Map();
  for (const m of db.estoque) juntar(movimentos, chaveEstoque(m.produto_nome, m.tamanho, m.tipo), m);
  for (const l of db.lotes || []) juntar(lotes, chaveEstoque(l.produto_nome, l.tamanho, l.tipo), l);
  const produtos = db.produtos.filter(p => p.ativo);

  // Época do ano: quanto a produção própria vendeu, no ano passado, nos 30 dias seguintes em
  // comparação com os 30 anteriores a esta data.
  const t = hoje(), passado = somaDias(t, -365);
  const entre = (vendas, de, ate) => soma(vendas.filter(x => x.data > de && x.data <= ate), x => x.q);
  const proprias = produtos.filter(p => p.producao_propria).flatMap(p => vendidos.get(chaveEstoque(p.nome, p.tamanho, p.tipo)) || []);
  const antes = entre(proprias, somaDias(passado, -30), passado), depois = entre(proprias, passado, somaDias(passado, 30));
  const epoca = antes > 0 && depois > 0 ? Math.min(2.5, Math.max(0.4, depois / antes)) : 1;

  for (const p of produtos) {
    const k = chaveEstoque(p.nome, p.tamanho, p.tipo), vendas = vendidos.get(k) || [], movs = movimentos.get(k) || [];
    const contagem = movs.filter(m => m.especie === "contagem")
      .sort((a, b) => a.data.localeCompare(b.data) || (a.criado_em || "").localeCompare(b.criado_em || "")).at(-1);
    let saldo = null;
    if (contagem) saldo = Number(contagem.quantidade)
      + soma(movs.filter(m => m.especie === "entrada" && depoisDe(contagem, m.data, m.criado_em)), m => m.quantidade)
      + soma((lotes.get(k) || []).filter(l => depoisDe(contagem, l.fabricado_em, l.criado_em)), l => l.quantidade)
      - soma(vendas.filter(x => depoisDe(contagem, x.data, x.criado)), x => x.q);
    const recente = entre(vendas, somaDias(t, -30), t) / 30;
    const porDia = recente > 0 ? recente * epoca : entre(vendas, passado, somaDias(passado, 30)) / 30;
    const item = { p, nome: chaveProduto(p), saldo, contagem, porDia, dias: saldo !== null && porDia > 0 ? Math.max(0, saldo) / porDia : null };
    if (p.producao_propria) {
      const limite = Number(p.dias_alerta) || DIAS_PADRAO, minimo = Number(p.estoque_minimo) || 0;
      item.situacao = saldo === null ? "contar"
        : saldo <= 0 || (minimo && saldo <= minimo) || (item.dias !== null && item.dias < limite) ? "vermelho"
        : (minimo && saldo <= minimo * 1.5) || (item.dias !== null && item.dias <= limite * 2) ? "amarelo" : "verde";
      item.produzir = ["vermelho", "amarelo"].includes(item.situacao) ? Math.max(0, Math.ceil(Math.max(porDia * 30, minimo * 2) - saldo)) : 0;
    }
    lista.set(k, item);
  }
  return { itens: [...lista.values()], epoca };
}

function telaEstoque(main) {
  if (!db.estoque) return void (main.innerHTML = `<div class="cartao"><h2>Falta criar o estoque no banco</h2><p>Rode o código do estoque no Supabase e recarregue a página.</p></div>`);
  filtro.buscaEstoque ??= "";
  comBusca(main, "Estoque", "buscaEstoque", (area, termo) => {
    area.classList.remove("cartao", "rolagem");
    const { itens, epoca } = calcularEstoque();
    const achou = itens.filter(i => semAcento(i.nome).includes(termo));
    const proprios = achou.filter(i => i.p.producao_propria)
      .sort((a, b) => NIVEIS[a.situacao][1] - NIVEIS[b.situacao][1] || (a.dias ?? 1e9) - (b.dias ?? 1e9) || a.nome.localeCompare(b.nome));
    const outros = achou.filter(i => !i.p.producao_propria && (i.saldo !== null || termo)).sort((a, b) => a.nome.localeCompare(b.nome));
    const conta = s => itens.filter(i => i.situacao === s).length;
    area.innerHTML = `<div class="grade kpis">
        <div class="cartao"><small>Produzir já</small><strong>${conta("vermelho")}</strong><em>produto(s) no vermelho</em></div>
        <div class="cartao"><small>Programar produção</small><strong>${conta("amarelo")}</strong><em>produto(s) no amarelo</em></div>
        <div class="cartao"><small>Tranquilo</small><strong>${conta("verde")}</strong><em>produto(s) no verde</em></div></div>
      <div class="cartao" style="margin-bottom:12px"><h2>Produção própria</h2>
        <p class="sub">${epoca > 1.1 ? "Nesta época as vendas costumam subir: o alerta já considera isso." : epoca < 0.9 ? "Nesta época as vendas costumam cair: o alerta pede menos." : "O alerta considera as vendas recentes e a época do ano."}</p>
        ${proprios.map(i => `<button type="button" class="termo ${i.situacao}" data-p="${i.p.id}">
          <span class="nome">${esc(i.nome)}</span><span class="selo">${NIVEIS[i.situacao][0]}</span>
          <span class="barra"><i style="width:${i.saldo === null ? 0 : i.dias === null ? 100 : Math.max(3, Math.min(100, i.dias / 30 * 100))}%"></i></span>
          <small>${i.saldo === null ? "conte o estoque para começar" : `${qtd(i.saldo)} em estoque · ${i.dias === null ? "sem vendas recentes" : i.saldo <= 0 ? "acabou" : i.dias > 90 ? "dura mais de 3 meses" : `dura uns ${Math.floor(i.dias)} dia(s)`}${i.produzir ? ` · <b>produzir ${qtd(i.produzir)}</b>` : ""}${i.saldo < 0 ? " · conte de novo" : ""}`}</small>
        </button>`).join("") || `<p>${termo ? "Nada com esse nome." : "Toque em “O que eu produzo” para marcar os produtos."}</p>`}</div>
      <div class="cartao rolagem"><h2>Revenda e outros</h2>
        <table><tr><th>Produto</th><th class="n">Estoque</th></tr>
        ${outros.map(i => `<tr><td><button type="button" class="leve" data-p="${i.p.id}">${esc(i.nome)}</button></td><td class="n">${i.saldo === null ? "sem contagem" : qtd(i.saldo)}</td></tr>`).join("") || `<tr><td colspan="2">Nenhum produto contado ainda.</td></tr>`}</table></div>`;
    for (const b of area.querySelectorAll("[data-p]")) b.onclick = () => formEstoqueProduto(itens.find(i => i.p.id === Number(b.dataset.p)));
  }, `<button type="button" id="producao">O que eu produzo</button><button type="button" id="contagem">Contagem</button>
      <button class="principal" id="entrada">+ Entrada</button>`, "Produto");
  main.querySelector("#producao").onclick = formProducao;
  main.querySelector("#contagem").onclick = formContagem;
  main.querySelector("#entrada").onclick = () => formEntrada();
}

const produtosAtivos = () => db.produtos.filter(p => p.ativo).sort((a, b) => chaveProduto(a).localeCompare(chaveProduto(b)));
const movimento = (p, especie, quantidade, data = hoje()) =>
  ({ produto_nome: p.nome, tipo: p.tipo || "", tamanho: p.tamanho || "", especie, quantidade, data });
function ligarBusca(form) {
  form.querySelector(".achar").oninput = e => {
    const termo = semAcento(e.target.value);
    for (const l of form.querySelectorAll(".lista-estoque label")) l.hidden = !semAcento(l.textContent).includes(termo);
  };
}

function formContagem() {
  const produtos = produtosAtivos();
  const form = abrirJanela("Contagem do estoque", `
    <p>Escreva quanto tem agora. O que ficar vazio não muda. Faça depois de lançar as vendas do dia.</p>
    <input type="search" class="achar" placeholder="Procurar produto">
    <div class="lista-estoque">${produtos.map(p => `<label><span>${esc(chaveProduto(p))}</span><input name="q${p.id}" inputmode="decimal" autocomplete="off"></label>`).join("")}</div>`,
    async form => {
      const lidos = produtos.map(p => [p, form[`q${p.id}`].value.trim()]).filter(([, v]) => v !== "");
      if (!lidos.length) throw new Error("preencha a quantidade de pelo menos um produto");
      const errado = lidos.find(([, v]) => !/^\d+([.,]\d+)?$/.test(v));
      if (errado) throw new Error(`confira a quantidade de ${chaveProduto(errado[0])}`);
      await Dados.salvarEstoque(lidos.map(([p, v]) => movimento(p, "contagem", numero(v))));
    });
  ligarBusca(form);
}

function formProducao() {
  const produtos = produtosAtivos();
  const form = abrirJanela("O que eu produzo", `
    <p>Marque o que é fabricado por vocês. Só esses recebem o alerta de produção.</p>
    <input type="search" class="achar" placeholder="Procurar produto">
    <div class="lista-estoque">${produtos.map(p => `<label class="marca"><input type="checkbox" name="p${p.id}" ${p.producao_propria ? "checked" : ""}><span>${esc(chaveProduto(p))}</span></label>`).join("")}</div>`,
    async form => {
      for (const p of produtos) {
        const marcado = form[`p${p.id}`].checked;
        if (marcado !== Boolean(p.producao_propria)) await Dados.salvarFicha(p.id, { producao_propria: marcado });
      }
    });
  ligarBusca(form);
}

function formEntrada() {
  const produtos = produtosAtivos();
  abrirJanela("Entrada de mercadoria", `
    <p>Para o que é comprado pronto. O que vocês fabricam entra pela sub-aba Lotes fabricados.</p>
    <label>Produto<select name="produto" required><option value="">Escolha o produto</option>
      ${produtos.filter(p => !p.producao_propria).map(p => `<option value="${p.id}">${esc(chaveProduto(p))}</option>`).join("")}</select></label>
    <div class="duas">${campo("Data", "data", hoje(), 'type="date" required')}${campo("Quantidade", "quantidade", "", 'inputmode="decimal" required')}</div>`,
    async form => {
      const d = dados(form), p = produtos.find(x => x.id === Number(d.produto));
      if (!p) throw new Error("escolha o produto");
      if (!(numero(d.quantidade) > 0)) throw new Error("preencha a quantidade");
      await Dados.salvarEstoque([movimento(p, "entrada", numero(d.quantidade), d.data)]);
    });
}

function formEstoqueProduto(i) {
  const p = i.p;
  abrirJanela(i.nome, `
    <p>${i.saldo === null ? "Ainda sem contagem." : `Estoque: <b>${qtd(i.saldo)}</b>. Última contagem em ${dataBR(i.contagem.data)}.`}
      ${i.porDia > 0 ? ` Saem cerca de ${qtd(i.porDia * 30)} por mês nesta época.` : ""}</p>
    ${campo("Contei agora (deixe vazio para não mudar)", "contado", "", 'inputmode="decimal" autocomplete="off"')}
    ${p.producao_propria ? `<div class="duas">${campo("Alertar quando durar menos de (dias)", "dias_alerta", p.dias_alerta ?? DIAS_PADRAO, 'inputmode="numeric"')}
      ${campo("Nunca menos que (unidades)", "estoque_minimo", p.estoque_minimo ?? "", 'inputmode="decimal"')}</div>` : ""}`,
    async form => {
      const d = dados(form);
      if (d.contado && !/^\d+([.,]\d+)?$/.test(d.contado)) throw new Error("confira a quantidade contada");
      if (p.producao_propria) await Dados.salvarFicha(p.id, { dias_alerta: Math.round(numero(d.dias_alerta)) || DIAS_PADRAO, estoque_minimo: d.estoque_minimo ? numero(d.estoque_minimo) : null });
      if (d.contado) await Dados.salvarEstoque([movimento(p, "contagem", numero(d.contado))]);
    });
}
