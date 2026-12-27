/* ============================================================
   PRAZOS DOS LAUDOS — Gerência › Vistoria › Prazos dos laudos
   ============================================================
   Pedido da Gerência (10/12/2026): acompanhar todos os laudos pendentes de todos os técnicos,
   com o prazo contado da vistoria, e enxergar de quem é cada atraso.

   Entra tudo o que já foi vistoriado e ainda não saiu aprovado: técnico sem enviar, laudo
   devolvido para correção e laudo esperando a Gerência. Cada linha diz com quem está, o prazo
   final, a situação e quantos dias ficou com o técnico e quantos com a Gerência — a conta é do
   servidor (src/laudos-prazo.js no backend, GET /api/laudos/prazos), a tela só mostra e filtra.
   Os dois prazos (técnico e total) a Gerência ajusta aqui mesmo.

   Arquivo à parte, como a Rede Nacional: o App.jsx só encaixa e entrega o apiFetch. */
import React, { useEffect, useMemo, useState } from "react";
import { Clock, RefreshCcw, Loader2, AlertTriangle, Users, Download, SlidersHorizontal, Save, FileText } from "lucide-react";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const VERDE = "#0F7259";
const VERMELHO = "#C62828";
const AMBAR = "#B26A00";

const lab = { fontSize: 12, fontWeight: 600, color: "#5a6a80" };
const inp = { padding: "8px 10px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 13.5, outline: "none", background: "#fff", fontFamily: "inherit", minWidth: 0 };
const th = { textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#5a6a80", padding: "8px 8px", borderBottom: `1px solid ${CINZA_BORDA}`, whiteSpace: "nowrap" };
const td = { fontSize: 13, padding: "8px 8px", borderBottom: `1px solid ${CINZA_CLARO}`, verticalAlign: "top" };
const btn = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: "none", background: AZUL_MEDIO, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" };
const btnLeve = { ...btn, background: "#fff", color: AZUL_MARINHO, border: `1px solid ${CINZA_BORDA}` };
const cartao = { background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 18, marginBottom: 16 };

const SITUACAO = {
  data_a_corrigir: { rotulo: "Data a corrigir", cor: VERMELHO, fundo: "#FDECEA" },
  atrasado: { rotulo: "Atrasado", cor: VERMELHO, fundo: "#FDECEA" },
  vence_hoje: { rotulo: "Vence hoje", cor: AMBAR, fundo: "#FFF4E5" },
  vence_amanha: { rotulo: "Vence amanhã", cor: AMBAR, fundo: "#FFF8EC" },
  no_prazo: { rotulo: "No prazo", cor: VERDE, fundo: "#E8F5EF" },
};
const ETAPAS = [
  ["", "Todas as etapas"],
  ["aguardando_envio", "Técnico ainda não enviou"],
  ["em_correcao", "Devolvido · técnico corrigindo"],
  ["com_gerencia", "Aguardando a Gerência"],
];

/* "2026-12-08" → "08/12" (ano só quando não é o corrente). Lido como texto: Date com data solta
   cai no dia anterior no fuso do Brasil. */
function fmtData(iso, hoje) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "—";
  return m[1] === String(hoje || "").slice(0, 4) ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}/${m[1]}`;
}
const fmtDias = (n) => `${Number(n || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d`;

function textoPrazo(p) {
  if (p.situacao === "data_a_corrigir") return p.dataInformada ? `"${p.dataInformada}" não é uma data válida` : "vistoria sem data";
  if (p.situacao === "atrasado") return `${p.diasDeAtraso} dia(s) de atraso`;
  if (p.situacao === "vence_hoje") return "vence hoje";
  if (p.situacao === "vence_amanha") return "vence amanhã";
  return `faltam ${p.diasParaVencer} dia(s)`;
}

function Selo({ situacao }) {
  const s = SITUACAO[situacao] || SITUACAO.no_prazo;
  return (
    <span style={{ display: "inline-block", fontSize: 11.5, fontWeight: 700, color: s.cor, background: s.fundo, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>
      {s.rotulo}
    </span>
  );
}

/* Barra técnico × Gerência: o desenho da "defesa do atraso" — de quem foram os dias. */
function BarraDias({ tecnico, gerencia }) {
  const total = (tecnico || 0) + (gerencia || 0);
  const pct = total > 0 ? Math.round((tecnico / total) * 100) : 100;
  return (
    <div style={{ minWidth: 130 }}>
      <div style={{ display: "flex", height: 7, borderRadius: 4, overflow: "hidden", background: CINZA_CLARO }} title={`Técnico ${fmtDias(tecnico)} · Gerência ${fmtDias(gerencia)}`}>
        <div style={{ width: `${pct}%`, background: AZUL_MEDIO }} />
        <div style={{ width: `${100 - pct}%`, background: "#B8912F" }} />
      </div>
      <div style={{ fontSize: 11.5, color: "#5a6a80", marginTop: 3, whiteSpace: "nowrap" }}>
        <span style={{ color: AZUL_MEDIO, fontWeight: 700 }}>Técnico {fmtDias(tecnico)}</span>
        {" · "}
        <span style={{ color: "#8a6a1f", fontWeight: 700 }}>Gerência {fmtDias(gerencia)}</span>
      </div>
    </div>
  );
}

function Kpi({ rotulo, valor, cor = AZUL_MARINHO, detalhe, ativo, onClick }) {
  return (
    <button onClick={onClick} style={{
      textAlign: "left", background: ativo ? "#EEF4FB" : "#fff", border: `1px solid ${ativo ? AZUL_MEDIO : CINZA_BORDA}`,
      borderRadius: 12, padding: "12px 14px", cursor: onClick ? "pointer" : "default", fontFamily: "inherit",
    }}>
      <div style={{ fontSize: 12, color: "#5a6a80", fontWeight: 600 }}>{rotulo}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: cor, lineHeight: 1.15 }}>{valor}</div>
      {detalhe && <div style={{ fontSize: 11.5, color: "#8593a8" }}>{detalhe}</div>}
    </button>
  );
}

function ConfigPrazo({ prazo, salvar }) {
  const [tec, setTec] = useState(prazo.diasTecnico);
  const [tot, setTot] = useState(prazo.diasTotal);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setTec(prazo.diasTecnico); setTot(prazo.diasTotal); }, [prazo.diasTecnico, prazo.diasTotal]);
  const mudou = Number(tec) !== prazo.diasTecnico || Number(tot) !== prazo.diasTotal;
  const invalido = !(Number(tec) >= 1 && Number(tot) >= 1 && Number(tec) <= Number(tot));
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
      <label style={{ display: "grid", gap: 4 }}>
        <span style={lab}>Técnico envia em até (dias)</span>
        <input type="number" min={1} max={60} value={tec} onChange={(e) => setTec(e.target.value)} style={{ ...inp, width: 110 }} />
      </label>
      <label style={{ display: "grid", gap: 4 }}>
        <span style={lab}>Laudo aprovado em até (dias)</span>
        <input type="number" min={1} max={90} value={tot} onChange={(e) => setTot(e.target.value)} style={{ ...inp, width: 110 }} />
      </label>
      <button style={{ ...btn, opacity: !mudou || invalido || salvando ? 0.5 : 1 }} disabled={!mudou || invalido || salvando}
        onClick={async () => { setSalvando(true); try { await salvar({ diasTecnico: Number(tec), diasTotal: Number(tot) }); } finally { setSalvando(false); } }}>
        {salvando ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Salvar prazos
      </button>
      <div style={{ fontSize: 12, color: "#8593a8", flexBasis: "100%" }}>
        Dias corridos, contados da data da vistoria.{" "}
        {prazo.padrao ? "Valores padrão — ainda não ajustados pela Gerência."
          : prazo.atualizadoPor ? `Ajustado por ${prazo.atualizadoPor}${prazo.atualizadoEm ? ` em ${new Date(prazo.atualizadoEm).toLocaleDateString("pt-BR")}` : ""}.` : ""}
        {invalido && <span style={{ color: VERMELHO }}> O prazo do técnico não pode passar do prazo total.</span>}
      </div>
    </div>
  );
}

/* Planilha para a defesa do atraso: uma linha por laudo, com os dias de cada um. ";" e BOM
   para o Excel em português abrir com acentos e colunas certas. */
function baixarCsv(lista, hoje) {
  const cab = ["Cliente", "Empreendimento", "Unidade", "Técnico", "Data da vistoria", "Etapa", "Prazo final", "Situação",
    "Dias desde a vistoria", "Dias com o técnico", "Dias com a Gerência", "Devoluções", "Técnico estourou o prazo dele", "Motivo da devolução"];
  const num = (n) => String(n ?? "").replace(".", ",");
  const linhas = lista.map((p) => [
    p.cliente, p.empreendimento, p.unidade, p.tecnicoNome || "Sem técnico", fmtData(p.dataVistoria, ""), p.etapaLabel,
    fmtData(p.prazoFinal, ""), `${SITUACAO[p.situacao]?.rotulo || p.situacao}${p.diasDeAtraso ? ` (${p.diasDeAtraso} d)` : ""}`,
    p.diasDesdeVistoria, num(p.diasComTecnico), num(p.diasComGerencia), p.devolucoes, p.tecnicoEstourou ? "sim" : "não", p.motivoDevolucao,
  ]);
  const esc = (v) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "﻿" + [cab, ...linhas].map((l) => l.map(esc).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `prazos-dos-laudos-${hoje || "hoje"}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AbaLaudosPrazos({ token, apiFetch, notify }) {
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [falha, setFalha] = useState("");
  const [tecnico, setTecnico] = useState("");
  const [etapa, setEtapa] = useState("");
  const [situacao, setSituacao] = useState("");
  const [busca, setBusca] = useState("");
  const [verConfig, setVerConfig] = useState(false);

  const carregar = async () => {
    setCarregando(true); setFalha("");
    try { setDados(await apiFetch("/api/laudos/prazos", { token })); }
    catch (e) { setFalha(e.message || "Não foi possível carregar os prazos."); }
    setCarregando(false);
  };
  useEffect(() => { carregar(); }, []);

  const salvarPrazo = async (prazo) => {
    try {
      await apiFetch("/api/laudos/prazos/config", { token, method: "PUT", body: prazo });
      notify?.("Prazos salvos. A lista foi recalculada.");
      await carregar();
    } catch (e) { notify?.(e.message || "Não foi possível salvar os prazos.", "erro"); }
  };

  const pendentes = dados?.pendentes || [];
  const hoje = dados?.hoje;
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return pendentes.filter((p) =>
      (!tecnico || (p.tecnicoId || "sem-tecnico") === tecnico)
      && (!etapa || p.etapa === etapa)
      && (!situacao || (situacao === "vencendo" ? (p.situacao === "vence_hoje" || p.situacao === "vence_amanha")
        : situacao === "tecnico" ? p.comQuem === "tecnico"
        : situacao === "gerencia" ? p.comQuem === "gerencia"
        : p.situacao === situacao))
      && (!q || `${p.cliente} ${p.empreendimento} ${p.unidade} ${p.tecnicoNome}`.toLowerCase().includes(q)));
  }, [pendentes, tecnico, etapa, situacao, busca]);

  const totais = useMemo(() => ({
    total: pendentes.length,
    atrasados: pendentes.filter((p) => p.situacao === "atrasado").length,
    semData: pendentes.filter((p) => p.situacao === "data_a_corrigir").length,
    vencendo: pendentes.filter((p) => p.situacao === "vence_hoje" || p.situacao === "vence_amanha").length,
    comTecnico: pendentes.filter((p) => p.comQuem === "tecnico").length,
    comGerencia: pendentes.filter((p) => p.comQuem === "gerencia").length,
    atrasoGerencia: pendentes.filter((p) => p.situacao === "atrasado" && p.diasComGerencia > p.diasComTecnico).length,
  }), [pendentes]);

  const alternar = (v) => setSituacao(situacao === v ? "" : v);

  if (carregando && !dados) {
    return <div style={cartao}><Loader2 size={16} className="spin" /> Carregando os laudos pendentes…</div>;
  }
  if (falha && !dados) {
    return (
      <div style={{ ...cartao, color: "#7a5320", background: "#FFF4E5", borderColor: "#F0C48A" }}>
        {falha}
        <button style={{ ...btnLeve, marginLeft: 10, padding: "5px 10px" }} onClick={carregar}><RefreshCcw size={13} /> Tentar de novo</button>
      </div>
    );
  }

  const prazo = dados?.prazo || { diasTecnico: 2, diasTotal: 5, padrao: true };

  return (
    <div>
      <div style={cartao}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
          <Clock size={20} color={AZUL_MARINHO} />
          <h2 style={{ margin: 0, fontSize: 18, color: AZUL_MARINHO }}>Prazos dos laudos</h2>
          <div style={{ flex: 1 }} />
          <button style={btnLeve} onClick={() => setVerConfig(!verConfig)}><SlidersHorizontal size={14} /> Prazos</button>
          <button style={btnLeve} onClick={() => baixarCsv(filtrados, hoje)} disabled={!filtrados.length}><Download size={14} /> Planilha</button>
          <button style={btnLeve} onClick={carregar}><RefreshCcw size={14} className={carregando ? "spin" : ""} /> Atualizar</button>
        </div>
        <p style={{ fontSize: 13, color: "#65758b", margin: "0 0 14px" }}>
          Tudo o que já foi vistoriado e ainda não saiu aprovado, de todos os técnicos. Prazo: o técnico envia
          em até <strong>{prazo.diasTecnico} dia(s)</strong> e o laudo sai aprovado em até <strong>{prazo.diasTotal} dia(s)</strong> da vistoria.
          A barra mostra de quem foram os dias — <span style={{ color: AZUL_MEDIO, fontWeight: 700 }}>técnico</span> até o envio e na correção,{" "}
          <span style={{ color: "#8a6a1f", fontWeight: 700 }}>Gerência</span> enquanto o laudo espera análise.
        </p>
        {verConfig && (
          <div style={{ background: CINZA_CLARO, borderRadius: 10, padding: 12, marginBottom: 14 }}>
            <ConfigPrazo prazo={prazo} salvar={salvarPrazo} />
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
          <Kpi rotulo="Pendentes" valor={totais.total} ativo={!situacao} onClick={() => setSituacao("")} />
          <Kpi rotulo="Atrasados" valor={totais.atrasados} cor={totais.atrasados ? VERMELHO : VERDE}
            detalhe={totais.atrasados ? `${totais.atrasoGerencia} com mais dias na Gerência` : "nenhum"} ativo={situacao === "atrasado"} onClick={() => alternar("atrasado")} />
          <Kpi rotulo="Vencem hoje/amanhã" valor={totais.vencendo} cor={totais.vencendo ? AMBAR : AZUL_MARINHO} ativo={situacao === "vencendo"} onClick={() => alternar("vencendo")} />
          {totais.semData > 0 && (
            <Kpi rotulo="Data a corrigir" valor={totais.semData} cor={VERMELHO} detalhe="acerte no cadastro" ativo={situacao === "data_a_corrigir"} onClick={() => alternar("data_a_corrigir")} />
          )}
          <Kpi rotulo="Com o técnico" valor={totais.comTecnico} cor={AZUL_MEDIO} detalhe="enviar ou corrigir" ativo={situacao === "tecnico"} onClick={() => alternar("tecnico")} />
          <Kpi rotulo="Com a Gerência" valor={totais.comGerencia} cor="#8a6a1f" detalhe="aguardando análise" ativo={situacao === "gerencia"} onClick={() => alternar("gerencia")} />
        </div>
      </div>

      {(dados?.porTecnico || []).length > 0 && (
        <div style={cartao}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Users size={17} color={AZUL_MARINHO} />
            <strong style={{ color: AZUL_MARINHO, fontSize: 15 }}>Por técnico</strong>
            <span style={{ fontSize: 12, color: "#8593a8" }}>— clique para filtrar a lista</span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {["Técnico", "Pendentes", "Com ele", "Com a Gerência", "Atrasados", "Passou do prazo dele", "Média de dias com ele", "Mais antigo"].map((h) => <th key={h} style={th}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {dados.porTecnico.map((t) => {
                  const chave = t.tecnicoId || "sem-tecnico";
                  const ativo = tecnico === chave;
                  return (
                    <tr key={chave} onClick={() => setTecnico(ativo ? "" : chave)} style={{ cursor: "pointer", background: ativo ? "#EEF4FB" : "transparent" }}>
                      <td style={{ ...td, fontWeight: 700 }}>{t.tecnicoNome}</td>
                      <td style={td}>{t.total}</td>
                      <td style={td}>{t.comTecnico}</td>
                      <td style={td}>{t.comGerencia}</td>
                      <td style={{ ...td, color: t.atrasados ? VERMELHO : "inherit", fontWeight: t.atrasados ? 800 : 400 }}>{t.atrasados}</td>
                      <td style={{ ...td, color: t.tecnicoEstourou ? AMBAR : "inherit", fontWeight: t.tecnicoEstourou ? 700 : 400 }}>{t.tecnicoEstourou}</td>
                      <td style={{ ...td, color: t.mediaDiasComTecnico > prazo.diasTecnico ? AMBAR : "inherit" }}>{fmtDias(t.mediaDiasComTecnico)}</td>
                      <td style={td}>{t.maisAntigoDias} dia(s)</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div style={cartao}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
          <label style={{ display: "grid", gap: 4, flex: "1 1 200px" }}>
            <span style={lab}>Buscar</span>
            <input style={inp} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Cliente, empreendimento, unidade…" />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={lab}>Técnico</span>
            <select style={inp} value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
              <option value="">Todos</option>
              {(dados?.porTecnico || []).map((t) => <option key={t.tecnicoId || "sem-tecnico"} value={t.tecnicoId || "sem-tecnico"}>{t.tecnicoNome}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={lab}>Etapa</span>
            <select style={inp} value={etapa} onChange={(e) => setEtapa(e.target.value)}>
              {ETAPAS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </label>
          {(tecnico || etapa || situacao || busca) && (
            <button style={{ ...btnLeve, padding: "8px 10px" }} onClick={() => { setTecnico(""); setEtapa(""); setSituacao(""); setBusca(""); }}>Limpar filtros</button>
          )}
        </div>

        {filtrados.length === 0 ? (
          <p style={{ color: "#8593a8", fontSize: 14, margin: 0 }}>
            {pendentes.length === 0 ? "Nenhum laudo pendente: tudo o que foi vistoriado já saiu aprovado. 🎉" : "Nada com esses filtros."}
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {["Situação", "Cliente / unidade", "Técnico", "Vistoria", "Etapa agora", "Prazo final", "De quem foram os dias"].map((h) => <th key={h} style={th}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filtrados.map((p) => (
                  <tr key={p.docId || p.clienteId} style={{ background: p.situacao === "atrasado" ? "#FFFBFA" : "transparent" }}>
                    <td style={td}>
                      <Selo situacao={p.situacao} />
                      <div style={{ fontSize: 11.5, color: SITUACAO[p.situacao]?.cor, marginTop: 3, whiteSpace: "nowrap" }}>{textoPrazo(p)}</div>
                    </td>
                    <td style={td}>
                      <div style={{ fontWeight: 700, color: AZUL_MARINHO }}>
                        {p.cliente}
                        {p.revistoria && <span style={{ fontSize: 10.5, fontWeight: 700, color: AZUL_MEDIO, marginLeft: 6 }}>REVISTORIA</span>}
                      </div>
                      <div style={{ fontSize: 12, color: "#65758b" }}>{[p.empreendimento, p.unidade].filter(Boolean).join(" · ") || "—"}</div>
                    </td>
                    <td style={td}>
                      {p.tecnicoNome || <span style={{ color: VERMELHO }}>Sem técnico</span>}
                      {p.tecnicoEstourou && (
                        <div style={{ fontSize: 11.5, color: AMBAR, fontWeight: 700, display: "flex", alignItems: "center", gap: 3, whiteSpace: "nowrap" }}>
                          <AlertTriangle size={11} /> passou do prazo dele ({fmtData(p.prazoTecnico, hoje)})
                        </div>
                      )}
                    </td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>
                      {fmtData(p.dataVistoria, hoje)}{p.horaVistoria ? ` ${p.horaVistoria}` : ""}
                      {p.diasDesdeVistoria !== null && <div style={{ fontSize: 11.5, color: "#8593a8" }}>há {p.diasDesdeVistoria} dia(s)</div>}
                    </td>
                    <td style={td}>
                      <div style={{ fontWeight: 600, color: p.comQuem === "gerencia" ? "#8a6a1f" : AZUL_MEDIO }}>{p.etapaLabel}</div>
                      {p.etapa === "aguardando_envio" && p.temRascunho && (
                        <div style={{ fontSize: 11.5, color: "#65758b", display: "flex", alignItems: "center", gap: 3 }}><FileText size={11} /> rascunho salvo no servidor</div>
                      )}
                      {p.reabertoEm && (
                        <div style={{ fontSize: 11.5, color: "#65758b" }}>já tinha sido aprovado; reaberto em {new Date(p.reabertoEm).toLocaleDateString("pt-BR")}</div>
                      )}
                      {p.devolucoes > 0 && <div style={{ fontSize: 11.5, color: "#65758b" }}>{p.devolucoes} devolução(ões)</div>}
                      {p.motivoDevolucao && <div style={{ fontSize: 11.5, color: "#7a5320", maxWidth: 260 }}>Motivo: {p.motivoDevolucao}</div>}
                    </td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtData(p.prazoFinal, hoje)}</td>
                    <td style={td}>{p.situacao === "data_a_corrigir" ? "—" : <BarraDias tecnico={p.diasComTecnico} gerencia={p.diasComGerencia} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ fontSize: 12, color: "#8593a8", margin: "12px 0 0" }}>
          Ficam de fora: base antiga importada, cadastros de ART/TRT, cancelados e vistorias marcadas para mais tarde hoje.
          A análise e a aprovação de cada laudo continuam em <strong>Visão geral › Laudos aguardando aprovação</strong>.
        </p>
      </div>
    </div>
  );
}
