/* ============================================================
   RESUMO E RITMO — Gerência › Indicadores
   ============================================================
   Pedido da Gerência (22/12/2026): "junte todos os indicadores, melhore, coloque novos… informações
   mais claras". Dois blocos, os dois com frase dizendo o que o número significa:

     - AgoraNaFn: o que precisa de atenção hoje. Não obedece ao período: é sempre o momento;
     - RitmoDasVistorias: espera do cliente, cancelamentos, revistorias, dia da semana e horário.

   As contas são funções puras (resumirAgora, resumirRitmo); as regras do que é feita, agendada ou
   está na fila vêm prontas do App.jsx, as mesmas do Agendamento. */
import React, { useMemo } from "react";
import { AlertTriangle, CalendarDays, Clock, DollarSign, FileText, Gauge, Hourglass, Star, Zap } from "lucide-react";
import { diaValido } from "./indicador-vistorias.jsx";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const VERDE = "#1B7F4B";
const AMBAR = "#8A5300";
const VERMELHO = "#C62828";
const TEXTO_APOIO = "#65758b";
const DIAS_DEMAIS = 3; // o mesmo limite da Fila de espera (tempoNaFila, no App.jsx)
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const emMs = (dia) => Date.parse(`${dia}T00:00:00Z`);
const diasEntre = (de, ate) => Math.round((emMs(ate) - emMs(de)) / 86400000);
const somarDias = (dia, n) => new Date(emMs(dia) + n * 86400000).toISOString().slice(0, 10);
const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const decimal = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const parte = (n, total) => (total ? Math.round((n / total) * 100) : 0);

/* vistorias: todas, sem recorte ({ dia, situacao }). fila: dia em que cada pedido em espera chegou. */
export function resumirAgora({ vistorias, fila, hoje }) {
  const agendadas = vistorias.filter((v) => v.situacao === "agendada" && diaValido(v.dia));
  const fim = somarDias(hoje, 6);
  const chegadas = fila.filter(diaValido);
  return {
    hoje: vistorias.filter((v) => v.dia === hoje).length,
    semana: agendadas.filter((v) => v.dia >= hoje && v.dia <= fim).length,
    semLaudo: agendadas.filter((v) => v.dia < hoje).length,
    fila: fila.length,
    maiorEspera: chegadas.length ? Math.max(0, ...chegadas.map((d) => diasEntre(d, hoje))) : 0,
  };
}

/* vistorias: as do período, pelo dia da visita. pedidos: os feitos no período, com os cancelados. */
export function resumirRitmo({ vistorias, pedidos, cancelados, hoje }) {
  /* A base antiga não tem o dia do pedido: o "criado em" dela é o dia da importação. */
  const esperas = vistorias
    .filter((v) => v.situacao === "feita" && !v.antiga && diaValido(v.pedidoEm) && diaValido(v.dia) && v.pedidoEm <= v.dia)
    .map((v) => diasEntre(v.pedidoEm, v.dia));
  const comDia = vistorias.filter((v) => diaValido(v.dia));
  /* A agenda do resto do mês ainda enche: um dia futuro com uma vistoria só puxava a média para baixo. */
  const passadas = comDia.filter((v) => v.dia <= hoje);
  const semana = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ nome: DIAS[d], total: 0, d }));
  comDia.forEach((v) => { semana.find((s) => s.d === new Date(emMs(v.dia)).getUTCDay()).total += 1; });
  const horas = new Map();
  vistorias.forEach((v) => {
    const h = /^(\d{1,2}):/.exec(v.hora || "")?.[1];
    if (h) horas.set(Number(h), (horas.get(Number(h)) || 0) + 1);
  });
  const chaves = [...horas.keys()];
  const horarios = chaves.length
    ? Array.from({ length: Math.max(...chaves) - Math.min(...chaves) + 1 }, (_, i) => Math.min(...chaves) + i)
      .map((h) => ({ nome: `${h}h`, total: horas.get(h) || 0 })) : [];
  return {
    espera: esperas.length ? { media: esperas.reduce((a, b) => a + b, 0) / esperas.length, quantas: esperas.length } : null,
    porDia: passadas.length ? passadas.length / new Set(passadas.map((v) => v.dia)).size : null,
    revistorias: vistorias.filter((v) => v.revistoria).length, total: vistorias.length,
    pedidos, cancelados,
    /* Domingo não tem expediente: só aparece se alguém marcou. */
    semana: semana.filter((s) => s.d !== 0 || s.total > 0), horarios,
    semHora: vistorias.length - [...horas.values()].reduce((a, b) => a + b, 0),
  };
}

function Quadro({ Icon, titulo, apoio, children }) {
  return (
    <section style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 20, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 6 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: CINZA_CLARO, display: "grid", placeItems: "center", flexShrink: 0 }}><Icon size={16} color={AZUL_MEDIO} /></div>
        <h3 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO }}>{titulo}</h3>
      </div>
      <p style={{ fontSize: 13, color: TEXTO_APOIO, margin: "0 0 14px" }}>{apoio}</p>
      {children}
    </section>
  );
}
const GRADE = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 10 };

function Numero({ rotulo, valor, explica, Icon, cor = AZUL_MARINHO }) {
  return (
    <div style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: "12px 14px", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, color: cor, minWidth: 0, overflowWrap: "anywhere" }}>{valor}</span>
        <Icon size={17} color={cor} style={{ flexShrink: 0, opacity: 0.75 }} />
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, color: "#33445a", marginTop: 2 }}>{rotulo}</div>
      <div style={{ fontSize: 12, color: TEXTO_APOIO, marginTop: 2, lineHeight: 1.35 }}>{explica}</div>
    </div>
  );
}

/* Poucas colunas e uma série só: cada uma leva o próprio número, e não precisa de eixo. */
function Colunas({ titulo, itens, nota }) {
  const maior = Math.max(1, ...itens.map((i) => i.total));
  return (
    <div style={{ minWidth: 0 }}>
      <h4 style={{ margin: "0 0 10px", fontSize: 13.5, color: AZUL_MARINHO }}>{titulo}</h4>
      {itens.some((i) => i.total)
        ? (
          <div role="list" style={{ display: "grid", gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}>
            {itens.map((i) => (
              <div key={i.nome} role="listitem" aria-label={`${i.nome}: ${conta(i.total, "vistoria", "vistorias")}`} title={`${i.nome}: ${conta(i.total, "vistoria", "vistorias")}`} style={{ textAlign: "center" }}>
                <div style={{ height: 130, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", borderBottom: "1px solid #C3CCD8" }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: AZUL_MARINHO, marginBottom: 3 }}>{i.total || ""}</span>
                  <span style={{ width: "min(24px, 64%)", height: (i.total / maior) * 108, background: AZUL_MEDIO, borderRadius: "4px 4px 0 0" }} />
                </div>
                <span style={{ fontSize: 11, color: TEXTO_APOIO }}>{i.nome}</span>
              </div>
            ))}
          </div>
        )
        : <p style={{ margin: 0, fontSize: 13, color: TEXTO_APOIO }}>Sem informação neste período.</p>}
      {nota && <p style={{ margin: "8px 0 0", fontSize: 12, color: TEXTO_APOIO }}>{nota}</p>}
    </div>
  );
}

/* pronto: a primeira carga terminou. Antes disso, "…": um zero diria "tudo em dia". */
export function AgoraNaFn({ vistorias, fila, hoje, laudosParaAprovar, aReceber, avaliacoes = [], pronto }) {
  const r = useMemo(() => resumirAgora({ vistorias, fila, hoje }), [vistorias, fila, hoje]);
  const nota = avaliacoes.length ? avaliacoes.reduce((s, a) => s + (Number(a.nota) || 0), 0) / avaliacoes.length : null;
  const v = (x) => (pronto ? x : "…");
  return (
    <Quadro Icon={Zap} titulo="Como a FN está agora" apoio="O que precisa de atenção hoje. Este quadro não muda com o período escolhido abaixo.">
      <div style={{ ...GRADE, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))" }}>
        <Numero Icon={CalendarDays} rotulo="Vistorias hoje" valor={v(r.hoje)} explica={`${v(r.semana)} para fazer até daqui a 6 dias, contando hoje`} />
        <Numero Icon={Hourglass} rotulo="Clientes esperando agendamento" valor={v(r.fila)} cor={r.maiorEspera >= DIAS_DEMAIS ? VERMELHO : AZUL_MARINHO}
          explica={!r.fila ? "ninguém na fila ✓" : r.maiorEspera ? `o mais antigo espera há ${conta(r.maiorEspera, "dia", "dias")}` : "todos chegaram hoje"} />
        <Numero Icon={AlertTriangle} rotulo="Vistorias sem laudo" valor={v(r.semLaudo)} cor={r.semLaudo ? AMBAR : AZUL_MARINHO}
          explica={r.semLaudo ? "a data já passou e o laudo não chegou" : "nenhum laudo atrasado ✓"} />
        <Numero Icon={FileText} rotulo="Laudos para você aprovar" valor={v(laudosParaAprovar)} cor={laudosParaAprovar ? AMBAR : AZUL_MARINHO}
          explica={laudosParaAprovar ? "estão na Visão geral" : "nada parado com você ✓"} />
        <Numero Icon={DollarSign} rotulo="Falta receber" valor={v(aReceber)} explica="de serviços já feitos, em todas as datas" />
        <Numero Icon={Star} rotulo="Nota dos clientes" valor={nota == null ? "–" : `${nota.toFixed(1).replace(".", ",")} de 5`} cor={nota != null && nota >= 4 ? VERDE : AZUL_MARINHO}
          explica={avaliacoes.length ? `média de ${conta(avaliacoes.length, "avaliação", "avaliações")}` : "nenhuma avaliação ainda"} />
      </div>
    </Quadro>
  );
}

export function RitmoDasVistorias({ vistorias, pedidos, cancelados, rotulo, pronto, hoje }) {
  const r = useMemo(() => resumirRitmo({ vistorias, pedidos, cancelados, hoje }), [vistorias, pedidos, cancelados, hoje]);
  const v = (x) => (pronto ? x : "…");
  return (
    <Quadro Icon={Gauge} titulo={`Ritmo das vistorias — ${rotulo}`} apoio="Quanto o cliente espera, quanto se perde no caminho e quando a agenda enche.">
      <div style={{ ...GRADE, marginBottom: 22 }}>
        <Numero Icon={Clock} rotulo="Espera até a vistoria" valor={v(r.espera ? `${decimal(r.espera.media)} ${decimal(r.espera.media) === "1" ? "dia" : "dias"}` : "–")}
          explica={r.espera ? `em média, do pedido até o dia da visita (${conta(r.espera.quantas, "vistoria", "vistorias")})` : "nenhuma vistoria feita pelo sistema no período"} />
        <Numero Icon={CalendarDays} rotulo="Vistorias por dia de trabalho" valor={v(r.porDia ? decimal(r.porDia) : "–")} explica="em média, nos dias com vistoria até hoje" />
        <Numero Icon={AlertTriangle} rotulo="Pedidos cancelados" valor={v(r.pedidos ? `${parte(r.cancelados, r.pedidos)}%` : "–")}
          explica={r.pedidos ? `${r.cancelados} de ${conta(r.pedidos, "vistoria pedida", "vistorias pedidas")} no período` : "nenhuma vistoria pedida no período"} />
        <Numero Icon={FileText} rotulo="Foram revistoria" valor={v(`${parte(r.revistorias, r.total)}%`)} explica={`${r.revistorias} de ${conta(r.total, "vistoria", "vistorias")}: retorno ao mesmo imóvel`} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 24 }}>
        <Colunas titulo="Dias da semana mais cheios" itens={r.semana} />
        <Colunas titulo="Horários mais usados" itens={r.horarios} nota={r.semHora > 0 && r.horarios.length > 0 ? `${conta(r.semHora, "vistoria não tem", "vistorias não têm")} horário no cadastro.` : null} />
      </div>
    </Quadro>
  );
}
