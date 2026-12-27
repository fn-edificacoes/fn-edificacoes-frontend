// dinheiro.js — lê e escreve valor em reais do jeito que se digita no Brasil. Puro.
//
// Cada tela lia de um jeito: em Despesas o ponto era apagado ("150.50" virava R$ 15.050,00), em
// Outras receitas era centavo ("1.500" virava R$ 1,50), e o limite do MEI digitado como no exemplo
// do próprio campo ("81.000") virava R$ 81 (auditoria de 26/12/2026). A regra é uma só, e é a mesma
// do servidor (src/dinheiro.js de lá) — mudou aqui, muda lá.

export const arred = (v) => Math.round((Number(v) || 0) * 100) / 100;

/* Devolve o número, null para campo vazio e NaN para o que não é valor.
   - vírgula é centavo: "1.500,00" → 1500 · "1500,5" → 1500.5;
   - só ponto, com grupos de três: milhar — "1.500" → 1500 · "81.000" → 81000;
   - só um ponto, sem ser milhar: centavo do teclado numérico — "150.50" → 150.5;
   - número que já chegou como número passa como está. */
export function lerValor(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  let t = String(v).replace(/R\$/i, "").replace(/[\s\u00a0]/g, "");
  if (t === "") return null;
  const negativo = t.startsWith("-");
  if (negativo) t = t.slice(1);
  if (!/^[\d.,]+$/.test(t) || !/\d/.test(t)) return NaN;
  if (t.includes(",")) {
    const [inteiro, centavos, sobra] = t.split(",");
    if (sobra !== undefined || centavos.includes(".")) return NaN;
    if (inteiro && !/^(\d+|\d{1,3}(\.\d{3})+)$/.test(inteiro)) return NaN;
    t = `${inteiro.replace(/\./g, "") || "0"}.${centavos || "0"}`;
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  } else if ((t.match(/\./g) || []).length > 1) {
    return NaN;
  }
  const n = Number(t);
  return Number.isFinite(n) ? (negativo ? -n : n) : NaN;
}

/* O texto de um campo já preenchido: 1500.5 → "1.500,50". Recebe o número (ou o texto que o servidor
   devolve, "1500.50"), nunca o que alguém digitou: isso é com lerValor. */
export function textoDoValor(v, { centavos = true } = {}) {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: centavos ? 2 : 0, maximumFractionDigits: 2 });
}

/* "R$ 1.500,00" */
export const reais = (v) => `${arred(v) < 0 ? "-" : ""}R$ ${textoDoValor(Math.abs(arred(v)))}`;

/* ================= Os pagamentos de um cadastro =================
   O servidor manda uma linha por pagamento (src/pagamentos.js de lá), cada uma com a data, a forma e a
   conta dela; devolução é linha negativa. O resumo do cadastro (pagamento, valorRecebido, pagoEm…) sai
   dessas linhas, e continua valendo para quem só precisa saber se está pago. */

const CENTAVO = 0.009;
export const recebidoNasLinhas = (cliente) => arred((cliente?.pagamentos || []).reduce((s, p) => s + (Number(p.valor) || 0), 0));

/* Quanto falta e quanto passou, do que foi lançado na cobrança. null = valor ainda não lançado. */
export function saldoDoCliente(cliente) {
  const temLinhas = (cliente?.pagamentos || []).length > 0;
  const cobrado = cliente?.valorCobrado == null ? null : Number(cliente.valorCobrado) || 0;
  const situacao = cliente?.pagamento || "Pendente";
  /* Sem linhas, vale o resumo: "Pago" sem o número do recebido é quitado pelo cobrado. */
  const recebido = temLinhas ? recebidoNasLinhas(cliente)
    : situacao === "Pendente" ? 0
    : Number(cliente?.valorRecebido) > 0 ? Number(cliente.valorRecebido) : situacao === "Pago" ? cobrado || 0 : 0;
  if (cobrado == null) return { cobrado, recebido, falta: null, aMais: 0 };
  const diferenca = arred(cobrado - recebido);
  return { cobrado, recebido, falta: diferenca > CENTAVO ? diferenca : 0, aMais: diferenca < -CENTAVO ? -diferenca : 0 };
}

/* O dinheiro de um cadastro, entrada por entrada, no dia em que se mexeu na conta. "dia" vazio é
   pagamento antigo sem data. Quem não tem linhas (pago da base antiga, sem valor lançado) entra com o
   resumo: "resumo" é { recebido, dia, forma, conta }, o que a ficha financeira diz dele. */
export function movimentosDe(cliente, resumo, diaDe) {
  const linhas = cliente?.pagamentos || [];
  if (linhas.length) {
    return linhas.map((p) => ({ ...p, valor: Number(p.valor) || 0, dia: diaDe(p.pagoEm) || "" }));
  }
  if (!(resumo?.recebido > 0)) return [];
  return [{ id: `resumo-${cliente.id}`, valor: resumo.recebido, dia: resumo.dia || "", forma: resumo.forma || "", conta: resumo.conta || "", origem: "antigo", cobrancaId: null, mpPaymentId: "" }];
}
