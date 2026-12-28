// Fase 3: metas, projeção, margem e prospecção. Usa as funções comuns de app.js.
const SITUACOES = ["A contatar", "Contatado", "Negociando", "Virou cliente", "Sem interesse"];
const faltaFase3 = main => { main.innerHTML = `<div class="cartao"><h2>Falta criar as tabelas</h2><p>Rode o código da fase 3 no Supabase e recarregue a página.</p></div>`; };

async function gravarGestao(acao) {
  try { await acao(); db = await Dados.carregar(); desenhar(); }
  catch (erro) { avisar(`Não salvou: ${erro.message}`); }
}

function campoImportacao(main) {
  const campo = main.querySelector("#arquivo-gestao");
  if (campo) campo.onchange = e => gravarGestao(async () => Dados.importarGestao(JSON.parse(await e.target.files[0].text())));
}
const caixaImportacao = `<div class="cartao form" style="margin-bottom:12px"><h2>Trazer custos e prospecção da planilha</h2><p>Escolha o arquivo <b>gestao.json</b>.</p><input type="file" id="arquivo-gestao" accept=".json" aria-label="Arquivo de custos e prospecção"></div>`;

function telaMetas(main) {
  if (!db.metas) return faltaFase3(main);
  const agora = hoje(), anoAtual = Number(agora.slice(0, 4)), mesAtual = Number(agora.slice(5, 7));
  filtro.anoMeta ??= mesAtual === 12 ? anoAtual + 1 : anoAtual;
  filtro.crescimento ??= 0;
  const ano = filtro.anoMeta;
  const validas = db.vendas.filter(v => !v.cancelada);
  const porMes = a => { const m = Array(12).fill(0); for (const v of validas) if (v.data.startsWith(`${a}-`)) m[v.data.slice(5, 7) - 1] += totalVenda(v); return m; };
  const base = porMes(ano - 1), real = porMes(ano);
  const fator = 1 + filtro.crescimento / 100;
  const projecao = base.map(v => v * fator);
  const meta = mes => Number(db.metas.find(m => m.ano === ano && m.mes === mes)?.valor || 0);

  const metaAgora = Number(db.metas.find(m => m.ano === anoAtual && m.mes === mesAtual)?.valor || 0);
  const vendidoAgora = porMes(anoAtual)[mesAtual - 1];

  // Ritmo: últimos 6 meses fechados contra os mesmos meses do ano anterior.
  let recente = 0, anterior = 0;
  const cache = {};
  const valor = (a, m) => (cache[a] ??= porMes(a))[m];
  for (let k = 1; k <= 6; k++) {
    const d = new Date(anoAtual, mesAtual - 1 - k, 1);
    recente += valor(d.getFullYear(), d.getMonth());
    anterior += valor(d.getFullYear() - 1, d.getMonth());
  }
  const ritmo = anterior ? Math.round((recente / anterior - 1) * 100) : null;
  const maximo = Math.max(1, ...base, ...projecao);

  // Margem: só entra item cujo produto tem custo cadastrado.
  const custoDe = new Map(db.produtos.filter(p => p.custo != null).map(p => [`${p.nome}|${p.tipo}|${p.tamanho}`, Number(p.custo)]));
  let vendido = 0, coberto = 0, lucro = 0;
  for (const v of validas.filter(v => v.data.startsWith(`${anoAtual}-`))) for (const i of v.itens) {
    vendido += Number(i.valor_total);
    const c = custoDe.get(`${i.produto_nome}|${i.tipo}|${i.tamanho}`);
    if (c != null) { coberto += Number(i.valor_total); lucro += Number(i.valor_total) - c * Number(i.quantidade); }
  }

  main.innerHTML = `<div class="topo"><h1>Metas e projeção</h1></div>
    ${custoDe.size ? "" : caixaImportacao}
    <div class="grade">
      <div class="cartao"><small>Meta de ${MESES[mesAtual - 1]}/${anoAtual}</small><strong>${metaAgora ? `${Math.round(vendidoAgora / metaAgora * 100)}%` : "—"}</strong>
        <em>${metaAgora ? `${reais(vendidoAgora)} de ${reais(metaAgora)}` : "sem meta cadastrada"}</em></div>
      <div class="cartao"><small>Projeção para ${ano}</small><strong>${reais(soma(projecao, x => x))}</strong><em>${ano - 1}: ${reais(soma(base, x => x))}</em></div>
      <div class="cartao"><small>Ritmo dos últimos 6 meses</small><strong>${ritmo === null ? "—" : `${ritmo > 0 ? "+" : ""}${ritmo}%`}</strong><em>contra os mesmos meses do ano anterior</em></div>
      <div class="cartao"><small>Lucro estimado em ${anoAtual}</small><strong>${coberto ? reais(lucro) : "—"}</strong>
        <em>${coberto ? `margem de ${Math.round(lucro / coberto * 100)}%, calculada sobre ${Math.round(coberto / vendido * 100)}% das vendas (as que têm custo)` : "cadastre o custo em Produtos"}</em></div>
    </div>
    <div class="cartao" style="margin-bottom:12px"><h2>Projeção mês a mês</h2>
      <div class="duas" style="margin-bottom:12px">
        <label>Quanto espera crescer sobre ${ano - 1} (%)<input id="crescimento" type="number" step="5" min="-90" max="300" value="${filtro.crescimento}"></label>
        <label>Ano<select id="ano-meta">${[anoAtual, anoAtual + 1].map(a => `<option ${a === ano ? "selected" : ""}>${a}</option>`).join("")}</select></label>
      </div>
      <div class="legenda"><span><i style="background:var(--serie2)"></i>Vendido em ${ano - 1}</span><span><i style="background:var(--serie1)"></i>Projeção ${ano}</span></div>
      <div class="colunas">${MESES.map((n, i) => `<div class="mes" tabindex="0" data-dica="${n}: ${reais(base[i])} em ${ano - 1}, projeção ${reais(projecao[i])}">
        <span style="background:var(--serie2);height:${base[i] / maximo * 100}%"></span><span style="background:var(--serie1);height:${projecao[i] / maximo * 100}%"></span></div>`).join("")}</div>
      <div class="rotulos">${MESES.map(n => `<span>${n}</span>`).join("")}</div>
      <p class="dica" aria-live="polite">A projeção repete o desenho do ano anterior, com o crescimento que você informar.</p>
    </div>
    <div class="cartao rolagem"><h2>Metas de ${ano}</h2>
      <p style="margin-bottom:10px"><button id="usar-projecao">Usar a projeção como meta nos meses sem meta</button></p>
      <table><tr><th>Mês</th><th class="n">Projeção</th><th class="n">Vendido</th><th class="n">Meta</th><th></th></tr>
      ${MESES.map((n, i) => `<tr><td>${n}</td><td class="n">${reais(projecao[i])}</td><td class="n">${real[i] ? reais(real[i]) : "—"}</td>
        <td class="n">${meta(i + 1) ? `${reais(meta(i + 1))}${real[i] >= meta(i + 1) ? " ✓" : ""}` : "—"}</td>
        <td class="n"><button class="leve" data-meta="${i + 1}">Definir</button></td></tr>`).join("")}</table></div>`;

  campoImportacao(main);
  main.querySelector("#crescimento").onchange = e => { filtro.crescimento = numero(e.target.value); desenhar(); };
  main.querySelector("#ano-meta").onchange = e => { filtro.anoMeta = Number(e.target.value); desenhar(); };
  main.querySelector("#usar-projecao").onclick = () => {
    const novas = projecao.map((v, i) => ({ ano, mes: i + 1, valor: Math.round(v) })).filter(m => m.valor > 0 && !meta(m.mes));
    if (!novas.length) return avisar("Todos os meses já têm meta.");
    gravarGestao(() => Dados.salvarMetas(novas));
  };
  for (const b of main.querySelectorAll("[data-meta]"))
    b.onclick = () => {
      const mes = Number(b.dataset.meta);
      abrirJanela(`Meta de ${MESES[mes - 1]}/${ano}`, campo("Valor (R$)", "valor", meta(mes) || Math.round(projecao[mes - 1]), 'inputmode="decimal" required'),
        form => Dados.salvarMetas([{ ano, mes, valor: numero(dados(form).valor) }]));
    };
  for (const m of main.querySelectorAll(".mes"))
    m.onmouseenter = m.onfocus = m.onclick = () => { main.querySelector(".dica").textContent = m.dataset.dica; };
}

function telaProspeccao(main) {
  if (!db.prospectos) return faltaFase3(main);
  filtro.situacaoProspecto ??= "";
  filtro.buscaProspecto ??= "";
  comBusca(main, "Prospecção", "buscaProspecto", (area, termo) => {
    const lista = db.prospectos
      .filter(p => !filtro.situacaoProspecto || p.situacao === filtro.situacaoProspecto)
      .filter(p => semAcento(`${p.nome} ${p.bairro || ""} ${p.cidade || ""}`).includes(termo))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    area.innerHTML = `<p><small>${lista.length} contato(s)</small></p><table><tr><th>Contato</th><th>Situação</th><th></th></tr>
      ${lista.slice(0, 150).map(p => {
        const fone = (p.telefone || "").replace(/\D/g, "");
        return `<tr><td><b>${esc(p.nome)}</b><br><small>${esc([p.endereco, p.bairro, p.cidade].filter(Boolean).join(", "))}</small>
          ${p.observacao ? `<br><small>📝 ${esc(p.observacao)}</small>` : ""}
          ${fone.length === 11 ? `<br><a href="https://wa.me/55${fone}" target="_blank" rel="noopener">WhatsApp ${esc(p.telefone)}</a>` : `<br><small>${esc(p.telefone)}</small>`}</td>
          <td><select data-situacao="${p.id}" aria-label="Situação de ${esc(p.nome)}">${SITUACOES.map(s => `<option ${s === p.situacao ? "selected" : ""}>${s}</option>`).join("")}</select></td>
          <td class="n"><button class="leve" data-nota="${p.id}">Anotar</button></td></tr>`;
      }).join("") || `<tr><td colspan="3">Nenhum contato aqui.</td></tr>`}</table>`;
    for (const s of area.querySelectorAll("[data-situacao]"))
      s.onchange = () => gravarGestao(() => Dados.salvarProspecto(Number(s.dataset.situacao), { situacao: s.value }));
    for (const b of area.querySelectorAll("[data-nota]"))
      b.onclick = () => {
        const p = db.prospectos.find(x => x.id === Number(b.dataset.nota));
        abrirJanela(`Anotação sobre ${p.nome}`, `<label>Anotação<textarea name="observacao" rows="5">${esc(p.observacao)}</textarea></label>`,
          form => Dados.salvarProspecto(p.id, { observacao: dados(form).observacao }));
      };
  }, `<select id="filtro-situacao" aria-label="Situação"><option value="">Todas</option>${SITUACOES.map(s => `<option ${s === filtro.situacaoProspecto ? "selected" : ""}>${s}</option>`).join("")}</select><button class="principal" id="novo-contato">+ Contato</button>`);
  if (!db.prospectos.length) { main.insertAdjacentHTML("beforeend", caixaImportacao); campoImportacao(main); }
  main.querySelector("#filtro-situacao").onchange = e => { filtro.situacaoProspecto = e.target.value; desenhar(); };
  main.querySelector("#novo-contato").onclick = () => abrirJanela("Novo contato",
    `${campo("Nome", "nome", "", "required")}${campo("Telefone com DDD", "telefone", "", 'type="tel"')}
     ${campo("Endereço", "endereco")}<div class="duas">${campo("Bairro", "bairro")}${campo("Cidade", "cidade")}</div>`,
    async form => {
      const d = dados(form);
      if (!d.nome) throw new Error("preencha o nome");
      await Dados.salvarProspecto(null, { nome: d.nome, telefone: d.telefone || null, endereco: d.endereco || null,
        bairro: d.bairro || null, cidade: d.cidade || null, situacao: "A contatar" });
    });
}

/* ---------- lotes de produção ---------- */
function telaLotes(main) {
  if (!db.lotes) return void (main.innerHTML = `<div class="cartao"><h2>Falta criar a tabela de lotes</h2><p>Rode o código dos lotes no Supabase e recarregue a página.</p></div>`);
  filtro.buscaLote ??= "";
  filtro.mesLote ??= 0;
  filtro.anoLote ??= 0;
  const anos = [...new Set([...db.lotes.map(l => Number(l.fabricado_em.slice(0, 4))), Number(hoje().slice(0, 4))])].sort();
  comBusca(main, "Lotes", "buscaLote", (area, termo) => {
    const lista = db.lotes
      .filter(l => !filtro.anoLote || Number(l.fabricado_em.slice(0, 4)) === filtro.anoLote)
      .filter(l => !filtro.mesLote || Number(l.fabricado_em.slice(5, 7)) === filtro.mesLote)
      .filter(l => semAcento(`${nomeDoLote(l)} ${l.numero}`).includes(termo))
      .sort((a, b) => b.fabricado_em.localeCompare(a.fabricado_em) || b.id - a.id);
    area.innerHTML = `<p><small>${lista.length} lote(s), <b>${soma(lista, l => l.quantidade).toLocaleString("pt-BR")}</b> unidade(s)</small></p>
      <table class="lotes"><tr><th>Fabricação</th><th>Produto</th><th>Lote</th><th class="n">Qtd.</th><th></th></tr>
      ${lista.map(l => `<tr><td>${dataBR(l.fabricado_em)}</td><td><b>${esc(nomeDoLote(l))}</b></td><td class="num-lote">${esc(l.numero)}</td>
        <td class="n">${Number(l.quantidade).toLocaleString("pt-BR")}</td>
        <td class="n"><button class="leve" data-editar="${l.id}">Editar</button><button class="leve" data-excluir="${l.id}">Excluir</button></td></tr>`).join("") || `<tr><td colspan="5">Nenhum lote aqui.</td></tr>`}</table>`;
    const achar = id => db.lotes.find(x => x.id === Number(id));
    for (const b of area.querySelectorAll("[data-editar]")) b.onclick = () => formLote(achar(b.dataset.editar));
    for (const b of area.querySelectorAll("[data-excluir]")) b.onclick = () => {
      const l = achar(b.dataset.excluir);
      confirmar("Excluir lote", `Excluir o lote ${l.numero} de ${nomeDoLote(l)}, fabricado em ${dataBR(l.fabricado_em)}?`, "Excluir", () => Dados.excluirLote(l.id));
    };
  }, `${seletor("mesLote", "Mês", [[0, "Todos os meses"], ...MESES.map((m, i) => [i + 1, m])], filtro.mesLote)}
      ${seletor("anoLote", "Ano", [[0, "Todos os anos"], ...anos.map(a => [a, a])], filtro.anoLote)}
      <button class="principal" id="novo-lote">+ Lote</button>`, "Produto ou número do lote");
  for (const s of main.querySelectorAll(".topo select")) s.onchange = () => { filtro[s.id] = Number(s.value); desenhar(); };
  main.querySelector("#novo-lote").onclick = () => formLote();
}

const nomeDoLote = l => chaveProduto({ nome: l.produto_nome, tamanho: l.tamanho, tipo: l.tipo });

function formLote(lote) {
  const opcoes = new Map(db.produtos.filter(p => p.ativo).map(p => [chaveProduto(p), { produto_nome: p.nome, tipo: p.tipo || null, tamanho: p.tamanho || null }]));
  const atual = lote ? nomeDoLote(lote) : "";
  // Um lote antigo pode ser de um produto que depois foi desativado.
  if (lote && !opcoes.has(atual)) opcoes.set(atual, { produto_nome: lote.produto_nome, tipo: lote.tipo, tamanho: lote.tamanho });
  abrirJanela(lote ? "Editar lote" : "Novo lote", `
    <label>Produto<select name="produto" required><option value="">Escolha o produto</option>
      ${[...opcoes.keys()].sort((a, b) => a.localeCompare(b)).map(n => `<option ${n === atual ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <div class="duas">${campo("Data de fabricação", "fabricado_em", lote?.fabricado_em || hoje(), 'type="date" required')}
      ${campo("Quantidade", "quantidade", lote?.quantidade ?? "", 'inputmode="decimal" required')}</div>
    ${campo("Número do lote", "numero", lote?.numero || "", "required")}`,
    async form => {
      const d = dados(form);
      const produto = opcoes.get(form.produto.value);
      if (!produto) throw new Error("escolha o produto");
      if (!(numero(d.quantidade) > 0)) throw new Error("preencha a quantidade");
      if (!d.numero) throw new Error("preencha o número do lote");
      await Dados.salvarLote(lote?.id, { ...produto, fabricado_em: d.fabricado_em, quantidade: numero(d.quantidade), numero: d.numero });
    });
}
