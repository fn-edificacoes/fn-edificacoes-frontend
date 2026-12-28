/* ============================================================
   INDICADOR DA DOCUMENTAÇÃO — aba Documentação › TRTs de reforma
   ============================================================
   Pedido da Gerência (20/12/2026): "um indicador melhor para a área de documentação". O de antes
   eram três contagens (Pedidos, Elaborando, Prontas) que só cresciam: não diziam quem está
   esperando, o que falta em cada pedido nem como anda o mês. Este responde às duas coisas:

     - Para fazer: pedidos em aberto, há quanto tempo esperam e qual dos dois documentos falta;
     - Resultado: entregas mês a mês, tempo até a entrega e o que falta receber.

   Tocar num número mostra aqueles pedidos na lista logo abaixo, que é da AbaDocumentacao
   (usePedidosFiltrados diz quais são).

   A base antiga (planilha ou PDFs de TRT) é serviço entregue. Ela conta nas entregas, no mês do
   serviço, e em mais nada: não tem data de pedido para medir o tempo, ninguém vai anexar a placa
   de uma obra de 2024, e o valor que falta nela é assunto do Setor de cobrança.

   Arquivo à parte, como a Rede Nacional: o App.jsx entrega os cadastros e as regras que são dele
   (o que é pedido em aberto, ficha financeira, dia local). */
import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, BarChart3, CalendarCheck, Clock, DollarSign, FileSignature, FolderOpen, HardHat, MailCheck, MailWarning, Send } from "lucide-react";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const VERDE = "#1B7F4B";
const VERMELHO = "#C62828";
const TEXTO_APOIO = "#65758b";

/* O mesmo limite da Fila de espera do Agendamento (tempoNaFila, no App.jsx): no terceiro dia o
   cliente já está esperando demais. */
const DIAS_DEMAIS = 3;
const JANELA_DO_TEMPO = 90; // dias de entregas que entram no tempo médio
const ALTURA_GRAFICO = 190;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nomeDoMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1];
const mesPorExtenso = (mes) => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;
const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const dataBr = (dia) => dia.split("-").reverse().join("/");

/* Dias corridos entre duas datas AAAA-MM-DD, em UTC de propósito: com a data local, a virada do
   horário de verão de outro fuso faria um dia ter 23 horas. */
const diasEntre = (de, ate) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000);

/* "2026-12" e -1 → "2026-11". */
function somarMeses(mes, n) {
  const total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/* ---------------- O retrato de cada pedido ----------------
   Quem decide se está pronto é o servidor (o status, refeito a cada documento anexado ou removido,
   e documentacao_pronta_em, o dia da entrega). Os documentos só dizem qual dos dois falta. */
export function lerPedidos({ clientes, documentos, tipos, emAberto, ehAntigo, ficha, diaLocal, hoje }) {
  const anexados = new Map();
  documentos.forEach((d) => anexados.set(d.clienteId, [...(anexados.get(d.clienteId) || []), d]));
  return clientes.map((cliente) => {
    const meus = anexados.get(cliente.id) || [];
    const antigo = ehAntigo(cliente);
    const aberto = emAberto(cliente);
    const f = antigo ? null : ficha(cliente);
    const entregue = antigo || f.realizado;
    const pedidoEm = antigo ? "" : diaLocal(cliente.criadoEm);
    const prontaEm = entregue ? diaLocal(antigo ? cliente.dataDesejada : cliente.documentacaoProntaEm) : "";
    /* A RT por e-mail: conta o primeiro envio, para o reenvio não mudar o mês dela. */
    const enviadaEm = cliente.docEmail?.primeiroEm ? diaLocal(cliente.docEmail.primeiroEm) : "";
    return {
      enviadaEm, emailFalhou: !!cliente.docEmail?.erro,
      semEnvio: !antigo && !enviadaEm && !aberto && tipos.every((t) => meus.some((d) => d.tipo === t)),
      cliente, documentos: meus, antigo, aberto, entregue, pedidoEm, prontaEm,
      faltaAssinada: aberto && !meus.some((d) => d.tipo === tipos[0]),
      faltaPlaca: aberto && !meus.some((d) => d.tipo === tipos[1]),
      espera: aberto && pedidoEm ? Math.max(0, diasEntre(pedidoEm, hoje)) : null,
      levou: pedidoEm && prontaEm ? Math.max(0, diasEntre(pedidoEm, prontaEm)) : null,
      /* A conta do Financeiro: entregue e não quitado, ou aberto com só uma parte paga. */
      aReceber: f?.aReceber || 0,
      /* Entregue sem valor lançado nem preço de tabela: o dinheiro existe, só não se sabe quanto. */
      semValor: !!f?.realizado && f.situacao !== "Pago" && f.origemValor === "sem valor",
    };
  });
}

/* Os grupos que cada número mostra. A ordem é a de quem trabalha: o que espera há mais tempo vem
   primeiro. Usa datas que não mudam quando o pedido anda (e o id no empate), para a lista não pular. */
const emOrdem = (data) => (a, b) => (data(a) || "9999").localeCompare(data(b) || "9999") || a.cliente.id.localeCompare(b.cliente.id);
const porPedido = emOrdem((p) => p.cliente.criadoEm);
const porEntrega = emOrdem((p) => p.prontaEm);
const porEnvio = (a, b) => (b.cliente.docEmail?.primeiroEm || "").localeCompare(a.cliente.docEmail?.primeiroEm || "") || a.cliente.id.localeCompare(b.cliente.id);
const GRUPOS = {
  enviadas: { rotulo: "RTs enviadas por e-mail", serve: (p) => !!p.enviadaEm, ordem: porEnvio },
  "sem-envio": { rotulo: "RTs prontas ainda não enviadas por e-mail", serve: (p) => p.semEnvio, ordem: porEntrega },
  abertos: { rotulo: "Pedidos em aberto", serve: (p) => p.aberto, ordem: porPedido },
  parados: { rotulo: `Esperando há ${DIAS_DEMAIS} dias ou mais`, serve: (p) => p.espera >= DIAS_DEMAIS, ordem: porPedido },
  assinada: { rotulo: "Falta o TRT assinado", serve: (p) => p.faltaAssinada, ordem: porPedido },
  placa: { rotulo: "Falta só a placa de obra", serve: (p) => p.faltaPlaca && !p.faltaAssinada, ordem: porPedido },
  receber: { rotulo: "Falta receber", serve: (p) => p.aReceber > 0 || p.semValor, ordem: porEntrega },
};
function grupoDe(filtro) {
  if (GRUPOS[filtro]) return GRUPOS[filtro];
  const envio = /^envio:(\d{4}-\d{2})$/.exec(filtro || "")?.[1];
  if (envio) return { rotulo: `RTs enviadas por e-mail em ${mesPorExtenso(envio)}`, serve: (p) => p.enviadaEm.startsWith(envio), ordem: porEnvio };
  const mes = /^mes:(\d{4}-\d{2})$/.exec(filtro || "")?.[1];
  return mes ? { rotulo: `Entregues em ${mesPorExtenso(mes)}`, serve: (p) => p.prontaEm.startsWith(mes), ordem: porEntrega } : null;
}

/* Os pedidos do número tocado. Quem já apareceu na lista continua nela até o filtro mudar: anexado o
   segundo documento, o pedido sai do número, mas o cartão não some debaixo da mão de quem ainda vai
   lançar o pagamento ali mesmo. */
export function usePedidosFiltrados(pedidos, filtro) {
  const vistos = useRef({ filtro: null, ids: new Set() });
  const grupo = grupoDe(filtro);
  if (vistos.current.filtro !== filtro) vistos.current = { filtro, ids: new Set() };
  if (!grupo) return null;
  const agora = pedidos.filter(grupo.serve);
  agora.forEach((p) => vistos.current.ids.add(p.cliente.id));
  return {
    rotulo: grupo.rotulo, quantos: agora.length,
    lista: pedidos.filter((p) => vistos.current.ids.has(p.cliente.id)).sort(grupo.ordem),
  };
}

/* ---------------- Os números ---------------- */
export function resumirPedidos(pedidos, hoje) {
  const contar = (chave) => pedidos.filter(GRUPOS[chave].serve).length;
  const mes = hoje.slice(0, 7);
  const entregues = {};
  const antigosNoMes = {};
  pedidos.forEach((p) => {
    const m = p.prontaEm.slice(0, 7);
    if (!m) return;
    entregues[m] = (entregues[m] || 0) + 1;
    if (p.antigo) antigosNoMes[m] = (antigosNoMes[m] || 0) + 1;
  });
  const tempos = pedidos.filter((p) => p.levou != null && diasEntre(p.prontaEm, hoje) <= JANELA_DO_TEMPO).map((p) => p.levou);
  const anos = [...new Set([...Object.keys(entregues), mes].map((m) => m.slice(0, 4)))].sort();
  return {
    enviadas: contar("enviadas"), enviadasNoMes: pedidos.filter((p) => p.enviadaEm.startsWith(mes)).length,
    semEnvio: contar("sem-envio"), comFalha: pedidos.filter((p) => p.semEnvio && p.emailFalhou).length,
    abertos: contar("abertos"), parados: contar("parados"), assinada: contar("assinada"), placa: contar("placa"),
    maiorEspera: Math.max(0, ...pedidos.map((p) => p.espera || 0)),
    mes, noMes: entregues[mes] || 0, mesAnterior: entregues[somarMeses(mes, -1)] || 0,
    tempo: tempos.length
      ? { media: tempos.reduce((a, b) => a + b, 0) / tempos.length, maior: Math.max(...tempos), quantos: tempos.length } : null,
    receber: {
      valor: pedidos.reduce((s, p) => s + p.aReceber, 0), quantos: contar("receber"),
      semValor: pedidos.filter((p) => p.semValor).length,
    },
    serie: Array.from({ length: 12 }, (_, i) => somarMeses(mes, i - 11))
      .map((m) => ({ mes: m, total: entregues[m] || 0, antigos: antigosNoMes[m] || 0 })),
    entregues, anos,
    antigos: pedidos.filter((p) => p.antigo && p.prontaEm).length,
    semData: pedidos.filter((p) => p.entregue && !p.prontaEm).length,
  };
}

const textoDias = (n) => (n < 0.5 ? "no mesmo dia" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: n < 10 ? 1 : 0 })} ${n < 1.05 ? "dia" : "dias"}`);

/* No quadro, a unidade sai menor que o número: do mesmo tamanho, ela quebrava a linha no celular. */
function Dias({ n }) {
  const texto = textoDias(n);
  const [numero, unidade] = texto.split(" ");
  return n < 0.5 ? <span style={{ fontSize: 17 }}>{texto}</span> : <>{numero} <span style={{ fontSize: 15 }}>{unidade}</span></>;
}

/* A linha do cartão que deixa conferir o número: quando o pedido chegou, há quanto tempo espera e,
   depois de pronto, quanto levou. */
export function PrazoDoPedido({ pedido }) {
  const p = pedido;
  if (p.antigo) return p.prontaEm ? <Prazo>Base antiga · serviço de {dataBr(p.prontaEm)}</Prazo> : <Prazo>Base antiga</Prazo>;
  if (p.aberto) {
    if (p.espera == null) return null;
    return (
      <Prazo cor={p.espera >= DIAS_DEMAIS ? VERMELHO : TEXTO_APOIO} forte={p.espera >= DIAS_DEMAIS}>
        Pedido em {dataBr(p.pedidoEm)} · {p.espera === 0 ? "chegou hoje" : `esperando há ${plural(p.espera, "dia", "dias")}`}
      </Prazo>
    );
  }
  if (!p.prontaEm) return null;
  return <Prazo>Entregue em {dataBr(p.prontaEm)}{p.levou != null ? ` · ${p.levou === 0 ? "no mesmo dia do pedido" : `levou ${textoDias(p.levou)}`}` : ""}</Prazo>;
}
const Prazo = ({ cor = TEXTO_APOIO, forte = false, children }) => (
  <div style={{ fontSize: 12, color: cor, fontWeight: forte ? 700 : 400, marginTop: 3 }}>{children}</div>
);

/* ---------------- Peças da tela ---------------- */

const ESTILOS = `
  .idoc-fila { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .idoc-resultado { display: grid; grid-template-columns: minmax(190px, 240px) minmax(0, 1fr); gap: 10px 22px; align-items: start; }
  .idoc-numeros { display: grid; gap: 10px; }
  .idoc-numero { display: flex; flex-direction: column; justify-content: flex-start; width: 100%; box-sizing: border-box; text-align: left; font-family: inherit; min-width: 0;
    background: #fff; border: 1px solid ${CINZA_BORDA}; border-radius: 12px; padding: 12px 14px; color: ${AZUL_MARINHO}; }
  button.idoc-numero { cursor: pointer; }
  button.idoc-numero:hover { border-color: ${AZUL_MEDIO}; background: #F7FAFD; }
  .idoc-numero[aria-pressed="true"], button.idoc-numero[aria-pressed="true"]:hover { border-color: ${AZUL_MEDIO}; background: #EAF2FB; box-shadow: inset 0 0 0 1px ${AZUL_MEDIO}; }
  .idoc-mes { position: relative; display: block; border: none; background: none; padding: 0; margin: 0; font-family: inherit; min-width: 0; cursor: pointer; }
  .idoc-mes[aria-disabled="true"] { cursor: default; }
  .idoc-mes .idoc-faixa { border-radius: 6px 6px 0 0; }
  .idoc-mes:hover .idoc-faixa, .idoc-mes:focus-visible .idoc-faixa { background: ${CINZA_CLARO}; }
  .idoc-numero:focus-visible, .idoc-mes:focus-visible, .idoc-link:focus-visible { outline: 2.5px solid ${AZUL_MARINHO}; outline-offset: 2px; }
  .idoc-link { border: none; background: none; padding: 4px 0; color: ${AZUL_MEDIO}; font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; }
  .idoc-envios { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  @media (max-width: 760px) {
    .idoc-envios { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .idoc-envios > :last-child { grid-column: 1 / -1; }
    .idoc-fila { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .idoc-resultado { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .idoc-numeros { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .idoc-numeros > :last-child { grid-column: 1 / -1; }
  }
`;

const Titulo = ({ children, dica }) => (
  <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", margin: "0 0 8px" }}>
    <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: AZUL_MARINHO }}>{children}</h4>
    {dica && <span style={{ fontSize: 12, color: TEXTO_APOIO }}>{dica}</span>}
  </div>
);

/* Um número. Com aoTocar, é botão: filtra a lista. Zero não filtra nada, então não vira botão. O número
   vem antes do rótulo para ficar na mesma altura em todos os quadros, com o rótulo em uma ou duas linhas. */
function Numero({ rotulo, valor, apoio, Icon, cor = AZUL_MARINHO, ativo = false, aoTocar = null }) {
  const Etiqueta = aoTocar ? "button" : "div";
  return (
    <Etiqueta className="idoc-numero" {...(aoTocar ? { type: "button", onClick: aoTocar, "aria-pressed": ativo } : {})}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: 25, fontWeight: 800, lineHeight: 1.2, color: cor, minWidth: 0, overflowWrap: "anywhere" }}>{valor}</span>
        <Icon size={17} color={cor} style={{ flexShrink: 0, opacity: 0.75 }} />
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3, marginTop: 2 }}>{rotulo}</span>
      <span style={{ fontSize: 12, color: TEXTO_APOIO, marginTop: 2, lineHeight: 1.35, minHeight: 16 }}>{apoio}</span>
    </Etiqueta>
  );
}

/* Entregas dos últimos 12 meses. Uma série só: a altura é o número, e o título diz o que é. Feito em
   HTML, e não em SVG esticado: no celular o texto do SVG encolheria junto e ninguém leria. Passar o
   mouse (ou chegar com o Tab) mostra o mês; tocar mostra os pedidos dele na lista. */
function Meses({ serie, filtro, aoFiltrar }) {
  const [foco, setFoco] = useState(null);
  const maior = Math.max(...serie.map((m) => m.total));
  const passo = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((p) => maior / p <= 4) || Math.ceil(maior / 4);
  const teto = passo * Math.max(2, Math.ceil(maior / passo));
  const marcas = Array.from({ length: teto / passo + 1 }, (_, i) => i * passo);
  const iMaior = serie.findIndex((m) => m.total === maior);
  const escrever = (i) => serie[i].total > 0 && (i === iMaior || i === serie.length - 1 || i === foco || filtro === `mes:${serie[i].mes}`);
  const m = foco == null ? null : serie[foco];
  return (
    /* O vão de cima é do número escrito sobre a coluna mais alta. */
    <div style={{ position: "relative", paddingLeft: 24, marginTop: 20 }} onMouseLeave={() => setFoco(null)}>
      <div aria-hidden="true" style={{ position: "absolute", left: 24, right: 0, top: 0, height: ALTURA_GRAFICO }}>
        {marcas.map((v) => (
          <div key={v} style={{ position: "absolute", left: 0, right: 0, bottom: `${(v / teto) * 100}%`, borderTop: `1px solid ${v === 0 ? "#C3CCD8" : "#E8EDF3"}` }}>
            <span style={{ position: "absolute", right: "100%", top: -7, marginRight: 7, fontSize: 11, lineHeight: "14px", color: TEXTO_APOIO, fontVariantNumeric: "tabular-nums" }}>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(${serie.length}, minmax(0, 1fr))` }}>
        {serie.map((x, i) => {
          const chave = `mes:${x.mes}`;
          const altura = `${(x.total / teto) * 100}%`;
          return (
            <button key={x.mes} type="button" className="idoc-mes" aria-disabled={!x.total} aria-pressed={filtro === chave}
              aria-label={`${mesPorExtenso(x.mes)}: ${plural(x.total, "entrega", "entregas")}`}
              onClick={() => x.total && aoFiltrar(chave)} onMouseEnter={() => setFoco(i)} onFocus={() => setFoco(i)} onBlur={() => setFoco(null)}>
              <span className="idoc-faixa" style={{ position: "relative", display: "block", height: ALTURA_GRAFICO }}>
                <span style={{ position: "absolute", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "min(24px, 64%)", height: altura,
                  background: filtro === chave ? AZUL_MARINHO : AZUL_MEDIO, borderRadius: "4px 4px 0 0" }} />
                {escrever(i) && (
                  <span style={{ position: "absolute", left: 0, right: 0, bottom: `calc(${altura} + 3px)`, textAlign: "center", fontSize: 12, fontWeight: 700, color: AZUL_MARINHO }}>{x.total}</span>
                )}
              </span>
              <span style={{ display: "block", marginTop: 6, fontSize: 11, lineHeight: "14px", color: i === serie.length - 1 ? AZUL_MARINHO : TEXTO_APOIO, fontWeight: i === serie.length - 1 ? 700 : 400 }}>
                {nomeDoMes(x.mes).slice(0, 3)}
                <span style={{ display: "block", minHeight: 14 }}>{i === 0 || x.mes.endsWith("-01") ? x.mes.slice(0, 4) : ""}</span>
              </span>
            </button>
          );
        })}
      </div>
      {m && (
        /* Ao lado da coluna, do lado que tem espaço: por cima, taparia o próprio número. */
        <div style={{
          position: "absolute", top: 4, zIndex: 2, pointerEvents: "none", background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 10,
          padding: "7px 10px", boxShadow: "0 6px 18px rgba(18,51,91,.14)", fontSize: 12, lineHeight: 1.45, color: "#4a5a70", width: 150, boxSizing: "border-box",
          ...(foco < serie.length / 2
            ? { left: `min(calc(24px + (100% - 24px) * ${(foco + 1) / serie.length}), calc(100% - 150px))` }
            : { right: `min(calc((100% - 24px) * ${(serie.length - foco) / serie.length}), calc(100% - 150px))` }),
        }}>
          <strong style={{ display: "block", color: AZUL_MARINHO, fontSize: 13 }}>{plural(m.total, "entrega", "entregas")}</strong>
          <span style={{ display: "block" }}>{maiuscula(mesPorExtenso(m.mes))}{foco === serie.length - 1 ? ", até hoje" : ""}</span>
          {m.antigos > 0 && <span style={{ display: "block" }}>{m.antigos === m.total ? "da base antiga" : `${m.antigos} da base antiga`}</span>}
        </div>
      )}
    </div>
  );
}

/* Os mesmos números do gráfico, e os anos que ele não mostra. */
function TabelaPorAno({ entregues, anos }) {
  const celula = { padding: "6px 8px", borderBottom: `1px solid ${CINZA_CLARO}`, fontSize: 12.5, textAlign: "right", fontVariantNumeric: "tabular-nums" };
  const total = (ano) => MESES.reduce((s, _, i) => s + (entregues[`${ano}-${String(i + 1).padStart(2, "0")}`] || 0), 0);
  return (
    <div style={{ overflowX: "auto", marginTop: 8 }}>
      <table style={{ borderCollapse: "collapse", width: "100%", maxWidth: 460 }}>
        <caption style={{ textAlign: "left", fontSize: 12, color: TEXTO_APOIO, paddingBottom: 4 }}>Entregas por mês e ano</caption>
        <thead>
          <tr>
            <th scope="col" style={{ ...celula, textAlign: "left", color: "#4a5a70" }}>Mês</th>
            {anos.map((a) => <th key={a} scope="col" style={{ ...celula, color: "#4a5a70" }}>{a}</th>)}
          </tr>
        </thead>
        <tbody>
          {MESES.map((nome, i) => (
            <tr key={nome}>
              <th scope="row" style={{ ...celula, textAlign: "left", fontWeight: 400 }}>{maiuscula(nome)}</th>
              {anos.map((a) => <td key={a} style={celula}>{entregues[`${a}-${String(i + 1).padStart(2, "0")}`] || "–"}</td>)}
            </tr>
          ))}
          <tr>
            <th scope="row" style={{ ...celula, textAlign: "left", borderBottom: "none" }}>Total</th>
            {anos.map((a) => <td key={a} style={{ ...celula, fontWeight: 700, borderBottom: "none", color: AZUL_MARINHO }}>{total(a)}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* pronto / documentosProntos: a primeira carga terminou. Antes disso os números ficam em "…" — um
   zero ali diria "tudo entregue" a quem só está com a internet lenta. */
export default function IndicadorDocumentacao({ pedidos, hoje, filtro, aoFiltrar, pronto, documentosProntos }) {
  const [tabela, setTabela] = useState(false);
  const r = useMemo(() => resumirPedidos(pedidos, hoje), [pedidos, hoje]);
  const tocar = (chave) => aoFiltrar(filtro === chave ? null : chave);
  const numero = (chave, { quantos, carregado = pronto, valor = quantos, apoio, ...resto }) => (
    <Numero {...resto} valor={carregado ? valor : "…"} apoio={carregado ? apoio : ""} ativo={filtro === chave}
      aoTocar={(carregado && quantos) || filtro === chave ? () => tocar(chave) : null} />
  );
  const anterior = nomeDoMes(somarMeses(r.mes, -1));
  return (
    <section aria-busy={!pronto} style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 20, minWidth: 0 }}>
      <style>{ESTILOS}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 14 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: CINZA_CLARO, display: "grid", placeItems: "center", flexShrink: 0 }}><BarChart3 size={16} color={AZUL_MEDIO} /></div>
        <h3 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO }}>Indicadores da documentação</h3>
      </div>

      <Titulo dica="Toque num número para ver só esses pedidos na lista.">Para fazer</Titulo>
      <div className="idoc-fila">
        {numero("abertos", {
          rotulo: "Em aberto", quantos: r.abertos, Icon: FolderOpen, cor: r.abertos ? AZUL_MARINHO : VERDE,
          apoio: !r.abertos ? "tudo entregue ✓" : r.maiorEspera ? `o mais antigo espera há ${plural(r.maiorEspera, "dia", "dias")}` : "todos chegaram hoje",
        })}
        {numero("parados", {
          rotulo: `Esperando há ${DIAS_DEMAIS} dias ou mais`, quantos: r.parados, Icon: r.parados ? AlertTriangle : Clock, cor: r.parados ? VERMELHO : VERDE,
          apoio: r.parados ? "comece por estes" : "ninguém esperando demais ✓",
        })}
        {numero("assinada", {
          rotulo: "Falta o TRT assinado", quantos: r.assinada, carregado: pronto && documentosProntos, Icon: FileSignature, apoio: "a emitir ou a assinar",
        })}
        {numero("placa", {
          rotulo: "Falta só a placa de obra", quantos: r.placa, carregado: pronto && documentosProntos, Icon: HardHat, apoio: "o TRT já está anexado",
        })}
      </div>

      <div style={{ marginTop: 18 }}>
        <Titulo dica="Cada cliente conta uma vez, mesmo com reenvio.">RTs enviadas por e-mail</Titulo>
        <div className="idoc-envios">
          {numero("enviadas", {
            rotulo: "RTs enviadas", quantos: r.enviadas, Icon: MailCheck, cor: r.enviadas ? VERDE : AZUL_MARINHO, apoio: "total, desde o início do envio",
          })}
          {numero(`envio:${r.mes}`, { rotulo: `Enviadas em ${nomeDoMes(r.mes)}`, quantos: r.enviadasNoMes, Icon: Send, apoio: "neste mês" })}
          {numero("sem-envio", {
            rotulo: "Prontas e não enviadas", quantos: r.semEnvio, carregado: pronto && documentosProntos, Icon: MailWarning,
            cor: r.comFalha ? VERMELHO : r.semEnvio ? AZUL_MARINHO : VERDE,
            apoio: r.comFalha ? `${plural(r.comFalha, "e-mail falhou", "e-mails falharam")}` : r.semEnvio ? "envie pelo botão de cada pedido" : "todas enviadas ✓",
          })}
        </div>
      </div>

      <div className="idoc-resultado" style={{ marginTop: 18 }}>
        <div style={{ minWidth: 0 }}>
          <Titulo>Resultado</Titulo>
          <div className="idoc-numeros">
            {numero(`mes:${r.mes}`, {
              rotulo: `Entregues em ${nomeDoMes(r.mes)}`, quantos: r.noMes, Icon: CalendarCheck, apoio: `${anterior} inteiro: ${r.mesAnterior}`,
            })}
            <Numero rotulo="Tempo médio até entregar" Icon={Clock} valor={!pronto ? "…" : r.tempo ? <Dias n={r.tempo.media} /> : "–"}
              apoio={!pronto ? "" : r.tempo
                ? `${plural(r.tempo.quantos, "entrega", "entregas")} em ${JANELA_DO_TEMPO} dias${r.tempo.maior > r.tempo.media ? `; a mais demorada levou ${textoDias(r.tempo.maior)}` : ""}`
                : `nenhuma entrega nos últimos ${JANELA_DO_TEMPO} dias`} />
            {numero("receber", {
              rotulo: "A receber", quantos: r.receber.quantos, valor: brl(r.receber.valor), Icon: DollarSign, cor: r.receber.quantos ? AZUL_MARINHO : VERDE,
              apoio: !r.receber.quantos ? "tudo pago ✓"
                : [`de ${plural(r.receber.quantos, "pedido", "pedidos")}`, r.receber.semValor && `${r.receber.semValor} sem valor lançado`].filter(Boolean).join(", "),
            })}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <Titulo dica="últimos 12 meses">Entregas por mês</Titulo>
          <Meses serie={r.serie} filtro={filtro} aoFiltrar={tocar} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2px 14px", flexWrap: "wrap", marginTop: 4 }}>
            <span style={{ fontSize: 12, color: TEXTO_APOIO }}>
              {!pronto ? "" : [
                r.antigos > 0 && `Inclui ${r.antigos} da base antiga, no mês de cada serviço.`,
                r.semData > 0 && `${plural(r.semData, "entrega sem data não aparece", "entregas sem data não aparecem")} no gráfico.`,
              ].filter(Boolean).join(" ")}
            </span>
            <button type="button" className="idoc-link" onClick={() => setTabela((t) => !t)} aria-expanded={tabela}>{tabela ? "Esconder tabela" : "Ver em tabela"}</button>
          </div>
          {tabela && <TabelaPorAno entregues={r.entregues} anos={r.anos} />}
        </div>
      </div>
    </section>
  );
}
