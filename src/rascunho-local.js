/* ============================================================================
   Rascunho da vistoria guardado no próprio celular — agora com as fotos.

   Por que existe: o técnico faz a vistoria dentro do apartamento, muitas vezes sem
   sinal, e o sistema só conversa com o servidor no "Enviar para gerência". Enquanto
   isso, tudo vive na memória da página. Celular descarta aba em segundo plano o tempo
   todo (é assim que ele libera memória), e quando isso acontece a vistoria se perde.

   O rascunho antigo usava localStorage, que tem teto de ~5 MB — uma única foto de
   celular ocupa de 2 a 5 MB. Por isso ele salvava tudo MENOS as fotos, e o técnico
   recuperava o texto com os registros fotográficos vazios: justamente a parte que não
   dá para refazer depois de sair do imóvel.

   IndexedDB não tem esse teto (o navegador libera uma fatia do disco livre, tipicamente
   centenas de MB), guarda valores grandes sem serializar tudo em uma string só, e
   funciona offline. É o armazenamento certo para este caso.

   Um rascunho automático POR CLIENTE (dez/2026). Havia um só para o aparelho inteiro: ao
   recarregar a página a tela voltava vazia e, quatro segundos depois, gravava esse vazio por
   cima da vistoria guardada. Abrir outro cliente fazia o mesmo com a do anterior.
   ========================================================================== */

import { vistoriaVazia } from "./vistoria-regras.js";

const BANCO_NOME = "fn-vistorias";
const BANCO_VERSAO = 1;
const LOJA = "rascunhos";
const PREFIXO_ANTIGO = "fn_laudo:"; // rascunhos do formato localStorage, sem fotos

/* A ligação fica aberta enquanto a página vive. Ela era aberta e fechada a cada gravação, e essa
   espera perdia o que tinha sido digitado no último instante: recarregando, a página morria antes de
   o banco responder que estava aberto. */
let ligacao = null;
function abrirBanco() {
  if (ligacao) return Promise.resolve(ligacao);
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Este navegador não guarda rascunhos."));
      return;
    }
    const req = indexedDB.open(BANCO_NOME, BANCO_VERSAO);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOJA)) db.createObjectStore(LOJA, { keyPath: "chave" });
    };
    req.onsuccess = () => {
      const db = req.result;
      const soltar = () => { if (ligacao === db) ligacao = null; };
      db.onclose = soltar;
      db.onversionchange = () => { soltar(); db.close(); };
      ligacao = db;
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error("Não foi possível abrir o armazenamento."));
  });
}

/* O iPhone derruba a ligação de quem ficou em segundo plano, e o primeiro uso depois disso falha:
   abre outra e tenta mais uma vez. */
async function comBanco(usar) {
  const db = await abrirBanco();
  try { return await usar(db); } catch {
    if (ligacao === db) ligacao = null;
    try { db.close(); } catch { /* já estava fechada */ }
    return usar(await abrirBanco());
  }
}

function transacao(db, modo, executar) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(LOJA, modo);
    const loja = t.objectStore(LOJA);
    let resultado;
    try { resultado = executar(loja); } catch (e) { reject(e); return; }
    /* Fecha a gravação na hora, sem esperar a resposta do pedido: é o que a faz valer mesmo com a
       página já indo embora. */
    if (modo === "readwrite") t.commit?.();
    t.oncomplete = () => resolve(resultado?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Gravação cancelada pelo navegador."));
  });
}

/* Lê registro por registro. O getAll() trazia todos de uma vez para a memória, com as fotos:
   poucas vistorias guardadas já bastavam para derrubar a aba num celular simples. */
function percorrer(db, visitar) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(LOJA, "readonly");
    const req = t.objectStore(LOJA).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      visitar(cursor.value);
      cursor.continue();
    };
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Leitura cancelada pelo navegador."));
  });
}

/* O salvamento automático: uma chave por cliente. Quem começa a preencher antes de escolher o
   cliente ganha uma chave própria a cada vez (chaveSemCliente), para uma não apagar a outra.
   "em-andamento" sozinho é o rascunho único de antes, que pode ainda estar no aparelho.
   Qualquer outra chave é um rascunho que o técnico guardou no botão "Salvar". */
const EM_ANDAMENTO = "em-andamento";
export const chaveEmAndamento = (clienteId) => `${EM_ANDAMENTO}:${clienteId}`;
export const chaveSemCliente = () => `${EM_ANDAMENTO}:sem-cliente-${Date.now().toString(36)}`;
const ehAutomatico = (chave) => String(chave).startsWith(EM_ANDAMENTO);

/* Grava (ou regrava) um rascunho.
   clienteId: o cadastro de quem é a vistoria. Sem ele, o rascunho reaberto era ligado pelo CPF
     ao primeiro cadastro que aparecesse — quem tem dois imóveis caía no errado.
   usuarioId: quem guardou. O celular pode ser de mais de um técnico.
   fotosEnviadas: as que já chegaram ao servidor (ver fotos-vistoria.js).
   laudoEm: quando foi enviado o laudo que está sendo corrigido; diz se o rascunho é mais novo. */
export async function salvarRascunho({ chave, nome, dados, itens, clienteId = null, usuarioId = null, fotosEnviadas = {}, laudoEm = null }) {
  const registro = {
    chave,
    nome: nome || "Sem nome",
    salvoEm: new Date().toISOString(),
    clienteId,
    usuarioId,
    laudoEm,
    fotosEnviadas,
    dados,
    // As fotos vão junto: é o motivo de este arquivo existir.
    itens: (itens || []).map(({ id, ...resto }) => resto),
  };
  await comBanco((db) => transacao(db, "readwrite", (loja) => loja.put(registro)));
  return { salvoEm: registro.salvoEm };
}

export async function listarRascunhos() {
  let lista = [];

  try {
    lista = await comBanco(async (db) => {
      const achados = [];
      await percorrer(db, (r) => {
        achados.push({
          chave: r.chave,
          nome: r.nome,
          salvoEm: r.salvoEm,
          nItens: (r.itens || []).length,
          nFotos: (r.itens || []).reduce((s, i) => s + (i.fotos?.length || 0), 0) + (r.dados?.fotoCliente ? 1 : 0),
          comFotos: true,
          automatico: ehAutomatico(r.chave),
          clienteId: r.clienteId || null,
          usuarioId: r.usuarioId || null,
          laudoEm: r.laudoEm || null,
          vazia: vistoriaVazia(r),
          // Só o que a lista mostra e o que religa um rascunho antigo ao cadastro. Nada de foto.
          dados: { contratante: { nome: r.dados?.contratante?.nome || "" }, imovel: { empreendimento: r.dados?.imovel?.empreendimento || "", unidade: r.dados?.imovel?.unidade || "" } },
        });
      });
      return achados;
    });
  } catch { /* sem IndexedDB: sobra o formato antigo abaixo */ }

  // Rascunhos gravados antes desta mudança continuam abríveis — sem as fotos, como eram.
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith(PREFIXO_ANTIGO))
      .forEach((k) => {
        try {
          const p = JSON.parse(window.localStorage.getItem(k));
          lista.push({
            chave: k, nome: p.nome, salvoEm: p.salvoEm,
            nItens: (p.itens || []).length, nFotos: 0,
            comFotos: false, automatico: false, antigo: true, dados: p.dados || {},
          });
        } catch { /* registro corrompido, ignora */ }
      });
  } catch { /* localStorage bloqueado */ }

  return lista.sort((a, b) => String(b.salvoEm).localeCompare(String(a.salvoEm)));
}

export async function abrirRascunho(chave) {
  if (String(chave).startsWith(PREFIXO_ANTIGO)) {
    const bruto = window.localStorage.getItem(chave);
    if (!bruto) throw new Error("Rascunho não encontrado.");
    const p = JSON.parse(bruto);
    // O formato antigo nunca guardou foto; devolve a lista vazia para o técnico saber.
    return {
      dados: p.dados, itens: (p.itens || []).map((i) => ({ ...i, fotos: [] })), comFotos: false,
      nome: p.nome, salvoEm: p.salvoEm, clienteId: null, laudoEm: null, fotosEnviadas: {},
    };
  }

  const r = await comBanco((db) => transacao(db, "readonly", (loja) => loja.get(chave)));
  if (!r) throw new Error("Rascunho não encontrado.");
  return {
    dados: r.dados, itens: (r.itens || []).map((i) => ({ ...i, fotos: i.fotos || [] })), comFotos: true,
    nome: r.nome, salvoEm: r.salvoEm, clienteId: r.clienteId || null, laudoEm: r.laudoEm || null,
    fotosEnviadas: r.fotosEnviadas || {},
  };
}

/* O rascunho automático de um cliente, ou null se não houver (ou se o navegador não guardar nada). */
export async function rascunhoDoCliente(clienteId) {
  try { return await abrirRascunho(chaveEmAndamento(clienteId)); } catch { return null; }
}

/* Laudo aprovado é documento emitido: a cópia que ficou no aparelho não serve para mais nada, e
   são fotos do imóvel e do cliente ocupando espaço. Nada é apagado por idade: um rascunho velho
   pode ser a única cópia de uma vistoria que ninguém enviou. */
export async function descartarAprovados(clienteIds) {
  const aprovados = new Set(clienteIds.map(chaveEmAndamento));
  const chaves = await comBanco(async (db) => {
    const achadas = [];
    await percorrer(db, (r) => { if (aprovados.has(r.chave)) achadas.push(r.chave); });
    return achadas;
  });
  for (const chave of chaves) await excluirRascunho(chave);
  return chaves.length;
}

export async function excluirRascunho(chave) {
  if (String(chave).startsWith(PREFIXO_ANTIGO)) {
    try { window.localStorage.removeItem(chave); } catch { /* nada a fazer */ }
    return;
  }
  await comBanco((db) => transacao(db, "readwrite", (loja) => loja.delete(chave)));
}

/* Quanto o navegador já deixou a gente usar e quanto ainda cabe. Serve para avisar o
   técnico antes de a gravação falhar, em vez de depois. */
export async function espacoDisponivel() {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return { usadoMB: usage / 1048576, totalMB: quota / 1048576 };
  } catch { return null; }
}
