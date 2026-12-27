/* prestacao-contas-regras.js — as contas da Prestação de contas (Financeiro), sem tela.

   Tudo sai de uma lista só: um recebimento por linha, na data em que o dinheiro entrou. Os gráficos, o PDF, a
   planilha e o ZIP leem essa mesma lista, e por isso batem entre si e com a receita do Financeiro "pelo recebido".
   Quem monta a lista é o App.jsx, com o receitaDoPeriodo de sempre: aqui não se decide o que é receita. */
import { arred } from "./dinheiro.js";

/* payment_type_id do Mercado Pago, do jeito que se fala. Os mesmos nomes do comprovante (comprovante-mp.js no backend). */
const TIPO_MP = { credit_card: "Cartão de crédito", debit_card: "Cartão de débito", prepaid_card: "Cartão pré-pago", ticket: "Boleto", bank_transfer: "Pix", account_money: "Saldo do Mercado Pago" };

/* "Mercado Pago" não diz se foi Pix ou cartão, e é isso que muda a tarifa. O sufixo separa o Pix que passou por lá
   do Pix que caiu em outra conta, que não paga tarifa nenhuma. */
export function formaDoRecebimento(forma, doMp) {
  const nome = doMp?.meio === "pix" ? "Pix" : TIPO_MP[doMp?.tipo] || "";
  if (nome) return /Mercado Pago/.test(nome) ? nome : `${nome} pelo Mercado Pago`;
  return forma || "Forma não informada";
}

const soEntradas = (linhas) => linhas.filter((l) => l.valor > 0);
const somar = (linhas, campo) => arred(linhas.reduce((s, l) => s + (Number(l[campo]) || 0), 0));

/* Entrou − devolvido − tarifas = o que ficou. "semTarifa" são os pagamentos do Mercado Pago de antes de o sistema
   guardar a tarifa: contam no que entrou, e a tela avisa que a tarifa deles não está na conta. */
export function resumir(linhas) {
  const entradas = soEntradas(linhas), pelaConta = entradas.filter((l) => l.ids);
  const entrou = somar(entradas, "valor"), devolvido = arred(-somar(linhas.filter((l) => l.valor < 0), "valor")), tarifas = somar(linhas, "taxa");
  const comTarifa = somar(pelaConta.filter((l) => l.taxa > 0), "valor");
  return {
    entrou, devolvido, tarifas, ficou: arred(entrou - devolvido - tarifas), quantidade: entradas.length,
    semTarifa: pelaConta.filter((l) => l.semTarifa).length,
    /* Sobre o que passou pelo Mercado Pago, e não sobre tudo: dinheiro vivo não paga tarifa. */
    percentual: comTarifa > 0 ? tarifas / comTarifa * 100 : 0,
  };
}

const doisDigitos = (n) => String(n).padStart(2, "0");
const juntar = (id, linhas) => ({ id, ...resumir(linhas) });
function agrupar(linhas, chave) {
  const grupos = new Map();
  linhas.forEach((l) => { const k = chave(l); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(l); });
  return grupos;
}
const doMes = (linhas, mes) => linhas.filter((l) => String(l.data || "").slice(0, 7) === mes);

/* Todos os dias do mês, inclusive os vazios: sem eles o gráfico encosta o dia 3 no dia 20. */
export function porDia(linhas, mes) {
  const [ano, mm] = mes.split("-").map(Number), grupos = agrupar(doMes(linhas, mes), (l) => l.data);
  return Array.from({ length: new Date(ano, mm, 0).getDate() }, (_, i) => `${mes}-${doisDigitos(i + 1)}`).map((dia) => juntar(dia, grupos.get(dia) || []));
}

/* Os doze meses que terminam em "ate" (AAAA-MM). */
export function porMes(linhas, ate, quantos = 12) {
  const [ano, mm] = ate.split("-").map(Number), grupos = agrupar(linhas, (l) => String(l.data || "").slice(0, 7));
  return Array.from({ length: quantos }, (_, i) => { const d = new Date(ano, mm - quantos + i, 1); return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}`; })
    .map((mes) => juntar(mes, grupos.get(mes) || []));
}

/* Do maior para o menor, só o que entrou. */
export function porForma(linhas) {
  return [...agrupar(soEntradas(linhas), (l) => l.formaCompleta)].map(([forma, lista]) => juntar(forma, lista)).sort((a, b) => b.entrou - a.entrou);
}

/* Escala de números redondos, com 4 faixas: 1, 2, 2,5 ou 5 vezes uma potência de 10. */
export function passoDaEscala(maior) {
  if (!(maior > 0)) return 25;
  const bruto = maior / 4, p = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map((f) => f * p).find((s) => s >= bruto - 1e-9);
}
