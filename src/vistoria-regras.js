/* ============================================================================
   Regras da vistoria em edição (puro: sem tela, sem rede, sem banco).

   Por que existe: a tela da vistoria perdia e misturava trabalho (auditoria de 26/12/2026).
   Recarregar a página zerava tudo e gravava o vazio por cima do rascunho; o técnico que saía
   do apartamento 101 e abria o 102 levava CPF, endereço e horário do primeiro para o laudo do
   segundo; item aberto e não preenchido contava como problema do imóvel. As decisões que
   evitam isso ficam aqui, pequenas e testáveis; a tela só as aplica.

   itemVazio e vistoriaVazia têm gêmeas no servidor (src/laudo-situacao.js do backend).
   ========================================================================== */

/* Item em branco: aberto e não preenchido. Só o ambiente escolhido não faz dele uma constatação. */
export function itemVazio(item) {
  if (!item || typeof item !== "object") return true;
  const temTexto = ["patologia", "titulo", "descricao", "recomendacao"].some((c) => String(item[c] || "").trim());
  return !temTexto && !(Array.isArray(item.fotos) && item.fotos.length > 0);
}

/* O item que já nasce com o formulário, em que ninguém tocou: sai quando chega um de verdade.
   Com o ambiente escolhido ele fica — alguém começou a preencher. */
export const itemIntocado = (item) => itemVazio(item) && !String(item?.local || "").trim();

/* Aprovado é documento emitido: ninguém regrava. Gêmea de STATUS_ENCERRADOS no servidor. */
export const laudoAprovado = (situacao) => ["aprovado", "laudo_finalizado", "enviado_cliente"].includes(situacao);

/* Tela que acabou de abrir. Não se guarda por cima de nada. */
export function vistoriaVazia({ dados = {}, itens = [] } = {}) {
  return !dados?.fotoCliente && (itens || []).every(itemVazio);
}

const momento = (iso) => { const t = new Date(iso || 0).getTime(); return Number.isNaN(t) ? 0 : t; };

/* Os dados do cliente no laudo. Enquanto a vistoria não foi enviada, manda o cadastro: o
   Atendimento pode ter corrigido o CPF ou remarcado o dia depois que o rascunho foi guardado.
   Enviada, manda o laudo — a Gerência pode ter ajustado o texto na aprovação —, e o cadastro só
   completa o que ficou em branco.
   `dados` é sempre a cópia DESTA vistoria (ou a ficha em branco), nunca a que estava na tela:
   era do que estava na tela que vinha o CPF do cliente anterior. */
export function comDadosDoCadastro(dados, cadastro, { laudoManda = false } = {}) {
  const juntar = (doLaudo, doCadastro) => (laudoManda ? doLaudo || doCadastro : doCadastro || doLaudo) || "";
  const { contratante = {}, imovel = {}, vistoria = {} } = dados;
  return {
    ...dados,
    contratante: {
      ...contratante,
      nome: juntar(contratante.nome, cadastro.nome),
      cpf: juntar(contratante.cpf, cadastro.cpf),
      /* O Instagram sai na página final do laudo, ao lado da foto com o cliente. */
      instagram: juntar(contratante.instagram, cadastro.instagram),
    },
    imovel: {
      ...imovel,
      construtora: juntar(imovel.construtora, cadastro.construtora),
      empreendimento: juntar(imovel.empreendimento, cadastro.empreendimento),
      unidade: juntar(imovel.unidade, cadastro.blocoTorre),
      endereco: juntar(imovel.endereco, cadastro.endereco),
      areaPrivativa: juntar(imovel.areaPrivativa, cadastro.areaPrivativa),
    },
    vistoria: {
      ...vistoria,
      data: juntar(vistoria.data, cadastro.dataDesejada),
      inicio: juntar(vistoria.inicio, cadastro.horarioDesejado),
      termino: juntar(vistoria.termino, cadastro.termino),
    },
  };
}

/* O rascunho ficou para trás: o laudo foi enviado depois dele. A comparação por `laudoEm` vem
   antes da hora porque a hora do rascunho é a do relógio do celular, que pode estar errado. */
export function rascunhoSuperado(rascunho, laudo) {
  if (!laudo) return false;
  if (rascunho.laudoEm && rascunho.laudoEm === laudo.laudo_criado_em) return false;
  return momento(rascunho.salvoEm) <= momento(laudo.laudo_criado_em);
}

/* Qual cópia abrir: a do aparelho ou a do servidor. null = nenhuma serve (abre o laudo enviado,
   ou a ficha em branco). A do servidor só ganha se for mais nova por mais de dois minutos: ela
   costuma ser a mesma do aparelho, mandada segundos depois, e a do aparelho abre sem internet. */
export function rascunhoParaContinuar({ local = null, servidor = null, laudo = null }) {
  const serve = (r) => r && !vistoriaVazia(r) && !rascunhoSuperado(r, laudo);
  const doAparelho = serve(local) ? { ...local, origem: "aparelho" } : null;
  const doServidor = servidor && serve({ ...servidor, salvoEm: servidor.atualizadoEm })
    ? { ...servidor, salvoEm: servidor.atualizadoEm, origem: "servidor" } : null;
  if (!doAparelho || !doServidor) return doAparelho || doServidor;
  return momento(doServidor.salvoEm) - momento(doAparelho.salvoEm) > 2 * 60 * 1000 ? doServidor : doAparelho;
}

/* De quem é um rascunho antigo, guardado sem o código do cadastro. Só religa quando um único
   cadastro tem o mesmo nome, empreendimento e unidade. Pelo CPF, quem tem dois imóveis (ou uma
   vistoria e uma revistoria) caía no primeiro da lista. */
export function cadastroDoRascunho(dados = {}, cadastros = []) {
  const chave = (...partes) => partes
    .map((p) => String(p || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim())
    .join("|");
  if (!dados?.contratante?.nome) return null;
  const procurado = chave(dados.contratante.nome, dados.imovel?.empreendimento, dados.imovel?.unidade);
  const iguais = cadastros.filter((c) => chave(c.nome, c.empreendimento, c.blocoTorre) === procurado);
  return iguais.length === 1 ? iguais[0] : null;
}

/* As conferências do laudo (validarIndicadoresLaudo) em uma frase para quem vai corrigir. */
export const textoDosErros = (erros = []) => erros
  .map((e) => `${e.mensagem}${e.itens?.length ? ` ${e.itens.length === 1 ? "Item" : "Itens"}: ${e.itens.join(", ")}.` : ""}`)
  .join(" ");
