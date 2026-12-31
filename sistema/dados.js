// Camada de dados. Com chave configurada usa o Supabase; sem chave, e só neste
// computador, usa o arquivo da planilha em modo demonstração (nada é gravado).
(() => {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const demo = local && (!window.CONFIG.chave || new URLSearchParams(location.search).has("demo"));
  const sb = window.CONFIG.chave && !demo ? window.supabase.createClient(window.CONFIG.url, window.CONFIG.chave) : null;

  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  async function tudo(tabela, colunas, ordem, desempate = "id", depoisDoId = 0) {
    const linhas = [];
    for (let de = 0; ; de += 1000) {
      let consulta = sb.from(tabela).select(colunas);
      if (depoisDoId) consulta = consulta.gt("id", depoisDoId);
      const parte = ok(await consulta.order(ordem).order(desempate).range(de, de + 999));
      linhas.push(...parte);
      if (parte.length < 1000) return linhas;
    }
  }

  // Como buscar cada parte. As que podem não existir no banco devolvem nulo, e o resto segue funcionando.
  const opcional = busca => () => busca().catch(() => null);
  const BUSCAS = {
    vendas: async depoisDoId => (await tudo("vendas", "*, itens_venda(*)", "data", "id", depoisDoId)).map(v => ({ ...v, itens: v.itens_venda })),
    clientes: () => tudo("clientes", "*", "nome"),
    produtos: () => tudo("produtos", "*", "nome"),
    taxas: () => tudo("taxas_pagamento", "*", "forma"),
    contas: opcional(() => tudo("contas", "*", "vencimento")),
    metas: opcional(async () => ok(await sb.from("metas").select("*"))),
    prospectos: opcional(() => tudo("prospectos", "*", "nome")),
    insumos: opcional(() => tudo("insumos", "*", "nome", "nome")),
    lotes: opcional(() => tudo("lotes", "*", "fabricado_em")),
    estoque: opcional(() => tudo("estoque_mov", "*", "data")),
    extrato: opcional(() => tudo("extrato_maquininha", "*", "data")),
  };
  let guardado = null;
  const mudou = new Set();

  const real = {
    demo: false,
    async sessao() { return ok(await sb.auth.getSession()).session; },
    async entrar(email, senha) { ok(await sb.auth.signInWithPassword({ email, password: senha })); },
    async sair() { guardado = null; mudou.clear(); await sb.auth.signOut(); },
    // Na primeira vez busca tudo; depois de salvar, só o que mudou (senão cada clique recarregava milhares de vendas).
    async carregar() {
      const completo = !guardado || mudou.has("tudo");
      const pedidos = [...mudou];
      const quais = completo ? Object.keys(BUSCAS) : [...new Set(pedidos.map(k => k.startsWith("vendas") ? "vendas" : k))];
      const soNovas = !completo && !mudou.has("vendasTodas");
      const lidas = await Promise.all(quais.map(async k => {
        if (k !== "vendas" || !soNovas) return [k, await BUSCAS[k]()];
        const ultima = guardado.vendas.reduce((n, v) => Math.max(n, v.id), 0);
        const novas = await BUSCAS.vendas(ultima);
        return [k, [...guardado.vendas, ...novas].sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id)];
      }));
      for (const k of pedidos) mudou.delete(k);
      guardado = Object.assign(guardado || {}, Object.fromEntries(lidas));
      return guardado;
    },
    async salvarVenda(v) { ok(await sb.rpc("salvar_venda", { v })); },
    async cancelarVenda(id) { ok(await sb.from("vendas").update({ cancelada: true }).eq("id", id)); },
    async salvarCliente(c) {
      const campos = { nome: c.nome, contato: c.contato };
      if (c.id) return ok(await sb.from("clientes").update(campos).eq("id", c.id));
      // O banco gera o código do cliente novo.
      return ok(await sb.from("clientes").insert(campos).select("codigo").single());
    },
    async salvarProduto(p) {
      // O id é gerado pelo banco: serve para achar o produto, mas não vai nos campos gravados.
      const { id, ...campos } = p;
      ok(id ? await sb.from("produtos").update(campos).eq("id", id) : await sb.from("produtos").insert(campos));
    },
    async incluirContas(lista) { ok(await sb.from("contas").insert(lista)); },
    async salvarConta(id, campos) { ok(await sb.from("contas").update(campos).eq("id", id)); },
    async excluirConta(id) { ok(await sb.from("contas").delete().eq("id", id)); },
    async importarContas(lista) {
      ok(await sb.from("contas").upsert(lista, { onConflict: "chave_importacao", ignoreDuplicates: true }));
    },
    async salvarLote(id, campos) {
      ok(id ? await sb.from("lotes").update(campos).eq("id", id) : await sb.from("lotes").insert(campos));
    },
    async excluirLote(id) { ok(await sb.from("lotes").delete().eq("id", id)); },
    async salvarEstoque(lista) { ok(await sb.from("estoque_mov").insert(lista)); },
    async renomearProduto(antigo, novo) { ok(await sb.rpc("renomear_produto", { antigo, novo })); },
    async incluirExtrato(lista) {
      ok(await sb.from("extrato_maquininha").upsert(lista, { onConflict: "chave", ignoreDuplicates: true }));
    },
    async salvarTaxa(id, campos) {
      ok(id ? await sb.from("taxas_pagamento").update(campos).eq("id", id) : await sb.from("taxas_pagamento").insert(campos));
    },
    async excluirTaxa(id) { ok(await sb.from("taxas_pagamento").delete().eq("id", id)); },
    async salvarMetas(lista) { ok(await sb.from("metas").upsert(lista, { onConflict: "ano,mes" })); },
    async salvarProspecto(id, campos) {
      ok(id ? await sb.from("prospectos").update(campos).eq("id", id) : await sb.from("prospectos").insert(campos));
    },
    async salvarFicha(id, campos) {
      ok(await sb.from("produtos").update(campos).eq("id", id));
    },
    async importarGestao(a) {
      // Só preenche produto que ainda não tem custo, para não apagar ajuste feito na tela.
      for (const c of a.custos)
        ok(await sb.from("produtos").update({ custo: c.custo }).eq("nome", c.nome).eq("tamanho", c.tamanho).is("custo", null));
      ok(await sb.from("prospectos").upsert(a.prospectos, { onConflict: "chave_importacao", ignoreDuplicates: true }));
    },
    async importar(arquivo, progresso) {
      ok(await sb.from("produtos").upsert(arquivo.produtos, { onConflict: "nome,tipo,tamanho", ignoreDuplicates: true }));
      ok(await sb.from("taxas_pagamento").upsert(arquivo.taxas, { onConflict: "forma,bandeira,maquininha", ignoreDuplicates: true }));
      for (let i = 0; i < arquivo.vendas.length; i += 200) {
        ok(await sb.rpc("importar_vendas", { lote: arquivo.vendas.slice(i, i + 200) }));
        progresso(Math.min(i + 200, arquivo.vendas.length), arquivo.vendas.length);
      }
    },
  };

  // Cada gravação anota o que precisa ser buscado de novo.
  const MUDA = {
    salvarVenda: ["vendasNovas", "clientes"], salvarCliente: ["clientes", "vendasTodas"],
    salvarProduto: ["produtos"], salvarFicha: ["produtos"],
    incluirContas: ["contas"], salvarConta: ["contas"], excluirConta: ["contas"], importarContas: ["contas"],
    salvarLote: ["lotes"], excluirLote: ["lotes"], salvarEstoque: ["estoque"],
    renomearProduto: ["produtos", "vendasTodas", "lotes", "estoque"], incluirExtrato: ["extrato"],
    salvarTaxa: ["taxas"], excluirTaxa: ["taxas"], salvarMetas: ["metas"], salvarProspecto: ["prospectos"],
    importarGestao: ["produtos", "prospectos"], importar: ["tudo"],
  };
  for (const [nome, partes] of Object.entries(MUDA)) {
    const gravar = real[nome];
    real[nome] = async (...args) => {
      // Cliente novo não muda nenhuma venda antiga.
      const agora = nome === "salvarCliente" && !args[0].id ? ["clientes"] : partes;
      try { return await gravar(...args); }
      finally { for (const k of agora) mudou.add(k); }
    };
  }
  // Venda cancelada: basta marcar a que já está na tela.
  const cancelar = real.cancelarVenda;
  real.cancelarVenda = async id => {
    await cancelar(id);
    const v = guardado?.vendas.find(x => x.id === id);
    if (v) v.cancelada = true;
  };

  let memoria;
  const proximoCodigo = clientes => "C" + String(1 + Math.max(0, ...clientes.map(c => /^C\d{7}$/.test(c.codigo) ? Number(c.codigo.slice(1)) : 0))).padStart(7, "0");
  const nova = (v, id, clientes) => {
    let c = clientes.find(x => x.nome.toLowerCase() === v.cliente.toLowerCase());
    if (!c) clientes.push(c = { id: clientes.length + 1, nome: v.cliente, contato: null, codigo: v.codigo || proximoCodigo(clientes) });
    return {
      id, data: v.data, cliente_id: c.id, cliente_nome: v.cliente, forma_pagamento: v.forma,
      bandeira: v.bandeira, maquininha: v.maquininha || null, frete: v.frete, entrega_tipo: v.entrega_tipo || null, frete_por: v.frete_por || null, taxa_valor: v.taxa_valor, cancelada: false, observacao: v.observacao || null,
      itens: v.itens.map(i => ({ produto_nome: i.produto, tipo: i.tipo, tamanho: i.tamanho,
        quantidade: i.quantidade, valor_unitario: i.unitario, valor_total: i.total })),
    };
  };

  const exemplo = {
    demo: true,
    async sessao() { return true; },
    async entrar() {},
    async sair() {},
    async carregar() {
      if (memoria) return memoria;
      const r = await fetch("../planilha/importacao.json");
      if (!r.ok) throw new Error("Rode scripts/preparar_importacao.py primeiro.");
      const a = await r.json();
      const clientes = [];
      // Só na demonstração: mostra como ficaria juntar as descrições em "Sem Identificação".
      const si = await fetch("../planilha/sem-identificacao.json");
      const descricoes = new Set((si.ok ? await si.json() : []).map(n => n.toLowerCase()));
      for (const v of a.vendas) if (descricoes.has(v.cliente.toLowerCase()))
        Object.assign(v, { observacao: /^(andr[eé]|cliente( na loja)?)$/i.test(v.cliente) ? null : v.cliente, cliente: "Sem Identificação", codigo: "APS00000" });
      const f = await fetch("../planilha/financeiro.json");
      const contas = f.ok ? (await f.json()).contas.map((c, i) => ({ id: i + 1, ...c })) : [];
      const g = await fetch("../planilha/gestao.json");
      const gestao = g.ok ? await g.json() : { custos: [], prospectos: [] };
      const fc = await fetch("../planilha/fichas.json");
      const fichas = fc.ok ? await fc.json() : { insumos: [], novos: [], fichas: [] };
      // Na demonstração os extratos começam vazios: dá para enviar os arquivos em Ajustes.
      const taxasInfinite = [["Cartão de Débito", "InfinitePay", { VISA: .0137, MASTERCARD: .0137, ELO: .0258 }],
        ["Cartão de Crédito", "InfinitePay", { VISA: .0315, MASTERCARD: .0315, ELO: .0491 }],
        ["Cartão de Crédito", "Link", { VISA: .0419, MASTERCARD: .0419 }]]
        .flatMap(([forma, maquininha, b]) => Object.entries(b).map(([bandeira, taxa]) => ({ forma, maquininha, bandeira, taxa })));
      memoria = {
        extrato: [],
        insumos: fichas.insumos,
        contas,
        metas: [],
        // Só na demonstração: três lotes das fichas, um deles para validar.
        lotes: [["Açaí Tradicional", "Caixa", "5L", "2026-12-04", 23, "08"], ["Sorvete de Chocolate", "Pote", "4L", "2026-07-14", 9, "1202", "numa folha está 14/07 e na outra 21/07"], ["Açaí com Morango", "Caixa", "5L", "2026-11-24", 6, "07"]]
          .map(([produto_nome, tipo, tamanho, fabricado_em, quantidade, numero, conferir], i) => ({ id: i + 1, produto_nome, tipo, tamanho, fabricado_em, quantidade, numero, conferir, criado_em: "2026-12-01" })),
        prospectos: gestao.prospectos.map((p, i) => ({ id: i + 1, ...p })),
        clientes,
        vendas: a.vendas.map((v, i) => nova(v, i + 1, clientes)),
        produtos: a.produtos.map((p, i) => ({ id: i + 1, ativo: true, custo: gestao.custos.find(c => c.nome === p.nome && c.tamanho === p.tamanho)?.custo ?? null, ...p })),
        taxas: [...a.taxas, ...taxasInfinite].map((t, i) => ({ id: i + 1, ...t })),
      };
      for (const n of fichas.novos) memoria.produtos.push({ id: memoria.produtos.length + 1, ativo: true, custo: null, ...n });
      for (const x of fichas.fichas)
        for (const pr of memoria.produtos) if (pr.nome.toLowerCase() === x.nome.toLowerCase() && pr.tamanho === x.tamanho && x.tipos.includes(pr.tipo)) pr.ficha = x.ficha;
      // Só na demonstração: contagens inventadas em 01/12, para o estoque aparecer preenchido.
      memoria.estoque = [];
      const exemploDe = (nome, tamanho, quantidade, propria) => {
        const vezes = x => memoria.vendas.reduce((n, v) => n + v.itens.filter(i => i.produto_nome === x.nome && i.tamanho === x.tamanho && (i.tipo || "") === (x.tipo || "") && v.data > "2026-10").length, 0);
        const p = memoria.produtos.filter(x => x.ativo && x.nome === nome && x.tamanho === tamanho).sort((a, b) => vezes(b) - vezes(a))[0];
        if (!p) return;
        p.producao_propria = propria;
        p.controla_estoque = true;
        memoria.estoque.push({ id: memoria.estoque.length + 1, produto_nome: p.nome, tipo: p.tipo || "", tamanho: p.tamanho || "", especie: "contagem", data: "2026-12-01", quantidade });
      };
      for (const [n, t, q] of [["Açaí Tradicional", "5L", 130], ["Açaí Tradicional", "300ml", 60], ["Açaí com Morango", "5L", 16], ["Açaí Tradicional", "1L", 25], ["Açaí Tradicional", "10L", 24], ["Casadinho", "4L", 7]]) exemploDe(n, t, q, true);
      exemploDe("Morango Congelado", "1Kg", 30, false);
      return memoria;
    },
    async salvarVenda(v) { memoria.vendas.push({ ...nova(v, memoria.vendas.length + 1, memoria.clientes), criado_em: new Date().toISOString() }); },
    async cancelarVenda(id) { memoria.vendas.find(v => v.id === id).cancelada = true; },
    async salvarCliente(c) {
      if (c.id) return void Object.assign(memoria.clientes.find(x => x.id === c.id), c);
      const novo = { ...c, id: memoria.clientes.length + 1, codigo: proximoCodigo(memoria.clientes) };
      memoria.clientes.push(novo);
      return novo;
    },
    async incluirContas(lista) { const criado_em = new Date().toISOString(); for (const c of lista) memoria.contas.push({ ...c, criado_em, id: Math.max(0, ...memoria.contas.map(x => x.id)) + 1 }); },
    async salvarConta(id, campos) { Object.assign(memoria.contas.find(x => x.id === id), campos); },
    async excluirConta(id) { memoria.contas = memoria.contas.filter(x => x.id !== id); },
    async salvarLote(id, campos) {
      if (id) Object.assign(memoria.lotes.find(x => x.id === id), campos);
      else memoria.lotes.push({ ...campos, criado_em: new Date().toISOString(), id: Math.max(0, ...memoria.lotes.map(x => x.id)) + 1 });
    },
    async excluirLote(id) { memoria.lotes = memoria.lotes.filter(x => x.id !== id); },
    async salvarEstoque(lista) { for (const m of lista) memoria.estoque.push({ ...m, criado_em: new Date().toISOString(), id: memoria.estoque.length + 1 }); },
    async renomearProduto(antigo, novo) {
      for (const p of memoria.produtos) if (p.nome === antigo) p.nome = novo;
      for (const x of [...memoria.vendas.flatMap(v => v.itens), ...memoria.lotes, ...memoria.estoque]) if (x.produto_nome === antigo) x.produto_nome = novo;
    },
    async incluirExtrato(lista) { for (const p of lista) memoria.extrato.push({ ...p, id: memoria.extrato.length + 1 }); },
    async salvarTaxa(id, campos) {
      if (id) Object.assign(memoria.taxas.find(x => x.id === id), campos);
      else memoria.taxas.push({ ...campos, id: Math.max(0, ...memoria.taxas.map(x => x.id)) + 1 });
    },
    async excluirTaxa(id) { memoria.taxas = memoria.taxas.filter(x => x.id !== id); },
    async salvarFicha(id, campos) {
      Object.assign(memoria.produtos.find(x => x.id === id), campos);
    },
    async salvarMetas(lista) {
      for (const n of lista) memoria.metas = [...memoria.metas.filter(m => m.ano !== n.ano || m.mes !== n.mes), n];
    },
    async salvarProspecto(id, campos) {
      if (id) Object.assign(memoria.prospectos.find(x => x.id === id), campos);
      else memoria.prospectos.push({ ...campos, id: memoria.prospectos.length + 1 });
    },
    async salvarProduto(p) {
      if (p.id) Object.assign(memoria.produtos.find(x => x.id === p.id), p);
      else memoria.produtos.push({ ...p, id: memoria.produtos.length + 1 });
    },
  };

  window.Dados = demo ? exemplo : sb ? real : null;
})();
