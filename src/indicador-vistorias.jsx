/* ============================================================
   VISTORIAS EM GRÁFICOS — Gerência › Indicadores
   ============================================================
   Pedido da Gerência (22/12/2026): número de vistorias por mês, semana e data, por vistoriador e por
   empreendimento, "tudo junto". É um painel só, e os gráficos conversam: tocar num técnico, num
   empreendimento ou numa coluna do tempo filtra os outros.

   Conta como vistoria a que foi feita (já tem laudo, ou veio da base antiga) e a que está agendada.
   Pedido na fila de espera ainda não é vistoria: fica fora dos gráficos e aparece na nota do rodapé.
   A data é a do serviço prestado, a mesma do resto da tela (dataDeReferencia, no App.jsx).

   Arquivo à parte, como o indicador da Documentação: o App.jsx entrega cada vistoria pronta
   ({ id, dia, situacao, tecnico, tecnicoNome, obra, obraNome }) já no período e na origem escolhidos. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Building2, CalendarDays, HardHat, X } from "lucide-react";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const TEXTO_APOIO = "#65758b";
/* Par conferido para daltonismo e contraste sobre fundo branco. */
const COR_FEITA = AZUL_MEDIO;
const COR_AGENDADA = "#C77700";

const ALTURA = 180;
const OBRAS_DE_INICIO = 10;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MODOS = { mes: { rotulo: "Por mês", largura: 44 }, semana: { rotulo: "Por semana", largura: 44 }, dia: { rotulo: "Por dia", largura: 34 } };

/* Contas de dia em UTC: a data é só um dia, e no fuso local a virada do horário mudaria o resultado. */
const emData = (dia) => new Date(`${dia}T00:00:00Z`);
const emTexto = (d) => d.toISOString().slice(0, 10);
const somarDias = (dia, n) => { const d = emData(dia); d.setUTCDate(d.getUTCDate() + n); return emTexto(d); };
const diaMes = (dia) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
const dataBr = (dia) => `${diaMes(dia)}/${dia.slice(0, 4)}`;
const plural = (n) => `${n} ${n === 1 ? "vistoria" : "vistorias"}`;

/* "2026-02-31" tem cara de data e não existe. */
export function diaValido(dia) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia || "")) return false;
  const d = emData(dia);
  return !Number.isNaN(d.getTime()) && emTexto(d) === dia;
}

/* A que coluna o dia pertence. A semana começa na segunda, como na agenda. */
export function inicioDaColuna(dia, modo) {
  if (modo === "mes") return `${dia.slice(0, 7)}-01`;
  if (modo === "semana") return somarDias(dia, -((emData(dia).getUTCDay() + 6) % 7));
  return dia;
}
function proximaColuna(inicio, modo) {
  if (modo === "mes") { const d = emData(inicio); d.setUTCMonth(d.getUTCMonth() + 1); return emTexto(d); }
  return somarDias(inicio, modo === "semana" ? 7 : 1);
}
function nomeDaColuna(inicio, modo) {
  if (modo === "mes") return `${MESES[Number(inicio.slice(5, 7)) - 1]} de ${inicio.slice(0, 4)}`;
  if (modo === "semana") return `semana de ${diaMes(inicio)} a ${dataBr(somarDias(inicio, 6))}`;
  return `${DIAS[emData(inicio).getUTCDay()]}, ${dataBr(inicio)}`;
}

/* As colunas, com as vazias no meio: pular a semana sem vistoria faria parecer que não houve parada.
   Com período escolhido vai do primeiro ao último dia dele; sem período, da primeira à última vistoria. */
export function montarColunas(itens, modo, { de, ate } = {}) {
  const dias = itens.map((v) => v.dia).sort();
  const primeiro = de || dias[0];
  const ultimo = ate || dias[dias.length - 1];
  if (!primeiro || !ultimo) return [];
  const colunas = new Map();
  for (let i = inicioDaColuna(primeiro, modo); i <= ultimo; i = proximaColuna(i, modo)) {
    colunas.set(i, { inicio: i, feita: 0, agendada: 0, total: 0 });
  }
  itens.forEach((v) => {
    const c = colunas.get(inicioDaColuna(v.dia, modo));
    if (c) { c[v.situacao] += 1; c.total += 1; }
  });
  return [...colunas.values()];
}

export function agrupar(itens, chave, nome) {
  const grupos = new Map();
  itens.forEach((v) => {
    const g = grupos.get(v[chave]) || { chave: v[chave], nomes: {}, feita: 0, agendada: 0, total: 0 };
    g.nomes[v[nome]] = (g.nomes[v[nome]] || 0) + 1;
    g[v.situacao] += 1;
    g.total += 1;
    grupos.set(v[chave], g);
  });
  /* O mesmo prédio pode vir com grafias diferentes: mostra a mais usada. */
  return [...grupos.values()]
    .map((g) => ({ ...g, nome: Object.entries(g.nomes).sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}

const ESTILOS = `
  .ivis button { font-family: inherit; }
  .ivis-duas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 24px; margin-top: 24px; }
  .ivis-coluna, .ivis-linha { background: none; border: 0; padding: 0; color: inherit; cursor: pointer; }
  .ivis-coluna:hover .ivis-faixa, .ivis-linha:hover, .ivis-linha:focus-visible { background: ${CINZA_CLARO}; }
  .ivis-linha { display: block; width: 100%; text-align: left; padding: 5px 6px; border-radius: 8px; }
  .ivis-coluna:focus-visible, .ivis-linha:focus-visible { outline: 2px solid ${AZUL_MEDIO}; outline-offset: -2px; border-radius: 6px; }
  .ivis-link { background: none; border: 0; padding: 4px 0; color: ${AZUL_MEDIO}; font-size: 12.5px; font-weight: 700; cursor: pointer; }
  .ivis select { font: inherit; font-size: 13px; padding: 7px 9px; border: 1px solid ${CINZA_BORDA}; border-radius: 8px; background: #fff; color: ${AZUL_MARINHO}; max-width: 100%; min-width: 0; }
`;

const Titulo = ({ Icon, children }) => (
  <h4 style={{ margin: "0 0 8px", fontSize: 13.5, fontWeight: 700, color: AZUL_MARINHO, display: "flex", alignItems: "center", gap: 7 }}>
    <Icon size={15} color={AZUL_MEDIO} />{children}
  </h4>
);
const Quadrado = ({ cor }) => <span style={{ width: 10, height: 10, borderRadius: 3, background: cor, display: "inline-block", flexShrink: 0 }} />;

function Numero({ rotulo, valor, cor, apoio }) {
  return (
    <div style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: "11px 14px" }}>
      <div style={{ fontSize: 25, fontWeight: 800, lineHeight: 1.2, color: AZUL_MARINHO }}>{valor}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#4a5a70", marginTop: 2 }}>{cor && <Quadrado cor={cor} />}{rotulo}</div>
      {apoio && <div style={{ fontSize: 12, color: TEXTO_APOIO, marginTop: 2 }}>{apoio}</div>}
    </div>
  );
}

const detalhe = (g) => [g.feita && `${g.feita} ${g.feita === 1 ? "feita" : "feitas"}`, g.agendada && `${g.agendada} ${g.agendada === 1 ? "agendada" : "agendadas"}`].filter(Boolean).join(", ");

/* Colunas de largura mínima fixa, com rolagem para o lado: anos de semanas não cabem na tela, e
   espremer faria sumir o número. Abre mostrando hoje. A frase acima do gráfico diz a coluna apontada
   (balão flutuante seria cortado pela rolagem, e no celular ficaria debaixo do dedo). */
function Tempo({ colunas, modo, hoje, escolhida, aoEscolher, cortaSemana }) {
  const [foco, setFoco] = useState(null);
  const rolagem = useRef(null);
  const atual = inicioDaColuna(hoje, modo);
  const { largura } = MODOS[modo];
  useEffect(() => {
    setFoco(null);
    const caixa = rolagem.current;
    if (!caixa) return;
    const i = colunas.findIndex((c) => c.inicio === atual);
    caixa.scrollLeft = i < 0 ? caixa.scrollWidth : Math.max(0, (i + 3) * (caixa.scrollWidth / colunas.length) - caixa.clientWidth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, colunas.length, colunas[0]?.inicio]);

  const maior = Math.max(1, ...colunas.map((c) => c.total));
  const passo = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((p) => maior / p <= 4) || Math.ceil(maior / 4);
  const teto = passo * Math.max(2, Math.ceil(maior / passo));
  const marcas = Array.from({ length: teto / passo + 1 }, (_, i) => i * passo);
  const c = colunas.find((x) => x.inicio === (foco || escolhida));
  return (
    <div>
      <p aria-live="polite" style={{ margin: "0 0 22px", fontSize: 12.5, minHeight: 18, color: "#4a5a70" }}>
        {c ? <><strong style={{ color: AZUL_MARINHO }}>{plural(c.total)}</strong> · {nomeDaColuna(c.inicio, modo)}{c.total > 0 && ` (${detalhe(c)})`}{cortaSemana(c.inicio) && " · só os dias do período escolhido"}</>
          : "Passe o mouse ou toque numa coluna para ver os detalhes."}
      </p>
      <div style={{ display: "flex" }}>
        <div aria-hidden="true" style={{ position: "relative", width: 30, height: ALTURA, flexShrink: 0 }}>
          {marcas.map((v) => (
            <span key={v} style={{ position: "absolute", right: 7, bottom: `calc(${(v / teto) * 100}% - 7px)`, fontSize: 11, lineHeight: "14px", color: TEXTO_APOIO, fontVariantNumeric: "tabular-nums" }}>{v}</span>
          ))}
        </div>
        {/* O vão de cima é do número escrito sobre a coluna mais alta: a rolagem corta o que sai dela. */}
        <div ref={rolagem} style={{ flex: 1, minWidth: 0, overflowX: "auto", overflowY: "hidden", marginTop: -18, paddingTop: 18 }} onMouseLeave={() => setFoco(null)}>
          <div style={{ position: "relative", minWidth: colunas.length * largura }}>
            <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 0, height: ALTURA }}>
              {marcas.map((v) => <div key={v} style={{ position: "absolute", left: 0, right: 0, bottom: `${(v / teto) * 100}%`, borderTop: `1px solid ${v === 0 ? "#C3CCD8" : "#E8EDF3"}` }} />)}
            </div>
            <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(${colunas.length}, minmax(${largura}px, 1fr))` }}>
              {colunas.map((x, i) => {
                const apagada = escolhida && escolhida !== x.inicio;
                const deHoje = x.inicio === atual;
                const virouAno = i === 0 || x.inicio.slice(0, 4) !== colunas[i - 1].inicio.slice(0, 4);
                return (
                  <button key={x.inicio} type="button" className="ivis-coluna" aria-pressed={escolhida === x.inicio}
                    aria-label={`${nomeDaColuna(x.inicio, modo)}: ${plural(x.total)}${x.total ? `, ${detalhe(x)}` : ""}`}
                    onClick={() => (x.total || escolhida === x.inicio) && aoEscolher(x.inicio)}
                    onMouseEnter={() => setFoco(x.inicio)} onFocus={() => setFoco(x.inicio)} onBlur={() => setFoco(null)}>
                    <span className="ivis-faixa" style={{ position: "relative", display: "block", height: ALTURA, opacity: apagada ? 0.35 : 1 }}>
                      <span style={{ position: "absolute", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "min(24px, 64%)", height: `${(x.total / teto) * 100}%`, display: "flex", flexDirection: "column", gap: x.feita && x.agendada ? 2 : 0 }}>
                        {x.agendada > 0 && <span style={{ flex: `${x.agendada} 1 0`, minHeight: 0, background: COR_AGENDADA, borderRadius: "4px 4px 0 0" }} />}
                        {x.feita > 0 && <span style={{ flex: `${x.feita} 1 0`, minHeight: 0, background: COR_FEITA, borderRadius: x.agendada ? 0 : "4px 4px 0 0" }} />}
                      </span>
                      {x.total > 0 && <span style={{ position: "absolute", left: 0, right: 0, bottom: `calc(${(x.total / teto) * 100}% + 3px)`, textAlign: "center", fontSize: 11.5, lineHeight: "14px", fontWeight: 700, color: AZUL_MARINHO }}>{x.total}</span>}
                    </span>
                    <span style={{ display: "block", marginTop: 6, paddingBottom: 6, fontSize: 11, lineHeight: "14px", whiteSpace: "nowrap", color: deHoje ? AZUL_MARINHO : TEXTO_APOIO, fontWeight: deHoje ? 800 : 400 }}>
                      {modo === "mes" ? MESES[Number(x.inicio.slice(5, 7)) - 1].slice(0, 3) : diaMes(x.inicio)}
                      <span style={{ display: "block", minHeight: 14 }}>
                        {modo === "dia" ? DIAS[emData(x.inicio).getUTCDay()].slice(0, 3) : virouAno ? x.inicio.slice(0, 4) : ""}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Barras({ grupos, escolhido, aoEscolher, limite }) {
  const [todos, setTodos] = useState(false);
  const maior = Math.max(1, ...grupos.map((g) => g.total));
  /* O escolhido aparece sempre, mesmo fora dos primeiros: sem ele, não haveria onde desmarcar. */
  const visiveis = !limite || todos ? grupos : grupos.filter((g, i) => i < limite || g.chave === escolhido);
  if (!grupos.length) return <p style={{ margin: 0, fontSize: 13, color: TEXTO_APOIO }}>Nenhuma vistoria neste recorte.</p>;
  return (
    <div>
      {visiveis.map((g) => (
        <button key={g.chave} type="button" className="ivis-linha" aria-pressed={g.chave === escolhido} title={`${g.nome}: ${detalhe(g)}`}
          onClick={() => aoEscolher(g.chave)} style={{ opacity: escolhido && g.chave !== escolhido ? 0.45 : 1 }}>
          <span style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, lineHeight: 1.35 }}>
            <span style={{ minWidth: 0, overflowWrap: "anywhere", fontWeight: g.chave === escolhido ? 800 : 500, color: "#33445a" }}>{g.nome}</span>
            <strong style={{ color: AZUL_MARINHO, fontVariantNumeric: "tabular-nums" }}>{g.total}</strong>
          </span>
          <span style={{ display: "flex", gap: 2, height: 10, marginTop: 3, width: `${(g.total / maior) * 100}%`, minWidth: 4 }}>
            {g.feita > 0 && <span style={{ flex: `${g.feita} 1 0`, background: COR_FEITA, borderRadius: g.agendada ? 0 : "0 4px 4px 0" }} />}
            {g.agendada > 0 && <span style={{ flex: `${g.agendada} 1 0`, background: COR_AGENDADA, borderRadius: "0 4px 4px 0" }} />}
          </span>
        </button>
      ))}
      {limite && grupos.length > limite && (
        <button type="button" className="ivis-link" style={{ marginLeft: 6 }} onClick={() => setTodos((t) => !t)}>
          {todos ? `Mostrar só os ${limite} primeiros` : `Ver todos (${grupos.length})`}
        </button>
      )}
    </div>
  );
}

function Tabela({ titulo, linhas }) {
  const celula = { padding: "6px 8px", borderBottom: `1px solid ${CINZA_CLARO}`, fontSize: 12.5, textAlign: "right", fontVariantNumeric: "tabular-nums" };
  return (
    <div style={{ overflow: "auto", maxHeight: 340 }}>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead><tr>{[titulo, "Feitas", "Agendadas", "Total"].map((t, i) => <th key={t} scope="col" style={{ ...celula, textAlign: i ? "right" : "left", color: AZUL_MARINHO, position: "sticky", top: 0, background: "#fff" }}>{t}</th>)}</tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave}>
              <th scope="row" style={{ ...celula, textAlign: "left", fontWeight: 400 }}>{l.nome}</th>
              <td style={celula}>{l.feita || "–"}</td><td style={celula}>{l.agendada || "–"}</td><td style={{ ...celula, fontWeight: 700 }}>{l.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* itens: vistorias feitas e agendadas do período. naFila: pedidos ainda sem agendamento.
   de/ate: o período escolhido (null em "Todo o período"). limiteFuturo: depois deste dia a data quase
   sempre é o ano digitado errado, e uma só esticaria o gráfico por décadas. */
export default function IndicadorVistorias({ itens, naFila = 0, anterior = null, rotulo, de, ate, hoje, limiteFuturo, modoInicial = "mes", carregando }) {
  const [modoEscolhido, setModo] = useState(null);
  const [tecnico, setTecnico] = useState("");
  const [obra, setObra] = useState("");
  const [coluna, setColuna] = useState(null);
  const [tabela, setTabela] = useState(false);
  const modo = modoEscolhido || modoInicial;

  /* Mudou o período: a coluna tocada pode nem existir mais. */
  useEffect(() => { setColuna(null); setModo(null); }, [de, ate]);

  const naLinhaDoTempo = (v) => diaValido(v.dia) && v.dia >= "2015-01-01" && v.dia <= limiteFuturo;
  const doTecnico = (v) => !tecnico || v.tecnico === tecnico;
  const daObra = (v) => !obra || v.obra === obra;
  const daColuna = (v) => !coluna || (naLinhaDoTempo(v) && inicioDaColuna(v.dia, modo) === coluna);

  const r = useMemo(() => {
    const dentro = itens.filter((v) => doTecnico(v) && daObra(v) && daColuna(v));
    const paraTempo = itens.filter((v) => doTecnico(v) && daObra(v));
    return {
      total: dentro.length, feitas: dentro.filter((v) => v.situacao === "feita").length,
      /* Cada gráfico ignora o próprio filtro: some com os outros e não há com o que comparar. */
      colunas: montarColunas(paraTempo.filter(naLinhaDoTempo), modo, { de, ate }),
      foraDoTempo: paraTempo.filter((v) => !naLinhaDoTempo(v)).length,
      tecnicos: agrupar(itens.filter((v) => daObra(v) && daColuna(v)), "tecnico", "tecnicoNome"),
      obras: agrupar(itens.filter((v) => doTecnico(v) && daColuna(v)), "obra", "obraNome"),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itens, modo, tecnico, obra, coluna, de, ate, limiteFuturo]);

  const porNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");
  const opcoes = useMemo(() => ({
    tecnicos: agrupar(itens, "tecnico", "tecnicoNome").sort(porNome), obras: agrupar(itens, "obra", "obraNome").sort(porNome),
  }), [itens]);
  /* Filtro que não existe no período novo prenderia a tela no zero sem dizer por quê. */
  useEffect(() => {
    if (tecnico && !opcoes.tecnicos.some((g) => g.chave === tecnico)) setTecnico("");
    if (obra && !opcoes.obras.some((g) => g.chave === obra)) setObra("");
  }, [opcoes, tecnico, obra]);

  const cortaSemana = (inicio) => modo === "semana" && !!de && (inicio < de || somarDias(inicio, 6) > ate);
  const notas = [
    naFila > 0 && `${naFila} ${naFila === 1 ? "pedido ainda na fila de espera não entra" : "pedidos ainda na fila de espera não entram"} na conta.`,
    r.foraDoTempo > 0 && `${plural(r.foraDoTempo)} sem data ou com data errada: ${r.foraDoTempo === 1 ? "conta" : "contam"} no total, mas não ${r.foraDoTempo === 1 ? "aparece" : "aparecem"} no gráfico do tempo.`,
  ].filter(Boolean).join(" ");

  return (
    <section className="ivis" aria-busy={!!carregando} style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 20, minWidth: 0 }}>
      <style>{ESTILOS}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 6 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: CINZA_CLARO, display: "grid", placeItems: "center", flexShrink: 0 }}><BarChart3 size={16} color={AZUL_MEDIO} /></div>
        <h3 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO }}>Vistorias em gráficos — {rotulo}</h3>
      </div>
      <p style={{ fontSize: 13, color: TEXTO_APOIO, margin: "0 0 14px" }}>Toque num técnico, num empreendimento ou numa coluna: os outros gráficos mostram só aquilo.</p>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <select aria-label="Vistoriador" value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
          <option value="">Todos os vistoriadores</option>
          {opcoes.tecnicos.map((g) => <option key={g.chave} value={g.chave}>{g.nome}</option>)}
        </select>
        <select aria-label="Empreendimento" value={obra} onChange={(e) => setObra(e.target.value)}>
          <option value="">Todos os empreendimentos</option>
          {opcoes.obras.map((g) => <option key={g.chave} value={g.chave}>{g.nome}</option>)}
        </select>
        {coluna && <span style={{ fontSize: 12.5, color: AZUL_MARINHO, background: "#EAF2FB", borderRadius: 8, padding: "7px 10px" }}>{nomeDaColuna(coluna, modo)}</span>}
        {(tecnico || obra || coluna) && (
          <button type="button" className="ivis-link" style={{ display: "inline-flex", alignItems: "center", gap: 4 }} onClick={() => { setTecnico(""); setObra(""); setColuna(null); }}><X size={13} /> Limpar filtros</button>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(105px, 1fr))", gap: 10, marginBottom: 20 }}>
        <Numero rotulo="Vistorias" valor={carregando ? "…" : r.total} apoio={anterior != null && !tecnico && !obra && !coluna && !carregando ? `período anterior: ${anterior}` : null} />
        <Numero rotulo="Feitas" valor={carregando ? "…" : r.feitas} cor={COR_FEITA} />
        <Numero rotulo="Agendadas" valor={carregando ? "…" : r.total - r.feitas} cor={COR_AGENDADA} />
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <Titulo Icon={CalendarDays}>Vistorias ao longo do tempo</Titulo>
        <div role="group" aria-label="Agrupar por" style={{ display: "flex", gap: 4, background: CINZA_CLARO, borderRadius: 10, padding: 3 }}>
          {Object.entries(MODOS).map(([chave, m]) => (
            <button key={chave} type="button" aria-pressed={modo === chave} onClick={() => { setModo(chave); setColuna(null); }}
              style={{ border: 0, borderRadius: 8, padding: "6px 11px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", background: modo === chave ? "#fff" : "transparent", color: modo === chave ? AZUL_MARINHO : TEXTO_APOIO, boxShadow: modo === chave ? "0 1px 3px rgba(18,51,91,.18)" : "none" }}>{m.rotulo}</button>
          ))}
        </div>
      </div>
      {r.colunas.length > 0
        ? <Tempo colunas={r.colunas} modo={modo} hoje={hoje} escolhida={coluna} aoEscolher={(c) => setColuna(coluna === c ? null : c)} cortaSemana={cortaSemana} />
        : <p style={{ margin: 0, fontSize: 13, color: TEXTO_APOIO }}>{carregando ? "Carregando…" : "Nenhuma vistoria com data neste recorte."}</p>}

      <div className="ivis-duas">
        <div style={{ minWidth: 0 }}>
          <Titulo Icon={HardHat}>Por vistoriador</Titulo>
          <Barras grupos={r.tecnicos} escolhido={tecnico} aoEscolher={(c) => setTecnico(tecnico === c ? "" : c)} />
        </div>
        <div style={{ minWidth: 0 }}>
          <Titulo Icon={Building2}>Por empreendimento</Titulo>
          <Barras grupos={r.obras} escolhido={obra} aoEscolher={(c) => setObra(obra === c ? "" : c)} limite={OBRAS_DE_INICIO} />
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2px 14px", flexWrap: "wrap", marginTop: 14 }}>
        <span style={{ fontSize: 12, color: TEXTO_APOIO }}>{carregando ? "" : notas}</span>
        <button type="button" className="ivis-link" aria-expanded={tabela} onClick={() => setTabela((t) => !t)}>{tabela ? "Esconder tabelas" : "Ver em tabela"}</button>
      </div>
      {tabela && (
        <div className="ivis-duas" style={{ marginTop: 8 }}>
          <Tabela titulo={MODOS[modo].rotulo.replace("Por ", "").replace(/^./, (l) => l.toUpperCase())} linhas={r.colunas.filter((c) => c.total).map((c) => ({ ...c, chave: c.inicio, nome: nomeDaColuna(c.inicio, modo) }))} />
          <Tabela titulo="Vistoriador" linhas={r.tecnicos} />
          <Tabela titulo="Empreendimento" linhas={r.obras} />
        </div>
      )}
    </section>
  );
}
