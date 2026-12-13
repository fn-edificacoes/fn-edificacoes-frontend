/* ============================================================
   REVISTORIA PELA EQUIPE — "Agendar revistoria" na ficha do cliente (dez/2026)
   ============================================================
   Arquivo à parte, como contratos.jsx: o App.jsx só encaixa a seção no "Editar cliente" e entrega
   o apiFetch (o único caminho para a API). Backend em src/revistoria-equipe.js.

   Antes só o cliente pedia revistoria, pelo portal. Retorno combinado por WhatsApp acabava marcado
   no cadastro da vistoria antiga, que já tem laudo aprovado: a agenda do técnico mostrava
   "Concluída" e o laudo novo era recusado com "devolva para correção". Aqui a Gerência e o
   Atendimento agendam a revistoria de verdade (cadastro novo, ligado ao original), e quando o
   retorno estava marcado no cadastro antigo a seção avisa e oferece devolvê-lo à data do laudo.

   Quem pode agendar e quando é decidido pelo servidor (laudo entregue, uma revistoria por vez). */
import React, { useEffect, useState } from "react";
import { RefreshCcw, AlertTriangle, CalendarClock, Loader2 } from "lucide-react";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const AMBAR = "#B26A00";
const ROXO = "#6E36BE";
const VERMELHO = "#C62828";

const lab = { fontSize: 12, fontWeight: 600, color: "#5a6a80", display: "block", marginBottom: 4 };
const inp = { padding: "9px 11px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 14, outline: "none", background: "#fff", fontFamily: "inherit", minWidth: 0, width: "100%", boxSizing: "border-box" };
const btn = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 14px", borderRadius: 8, border: "none", background: ROXO, color: "#fff", fontSize: 13.5, fontWeight: 700, cursor: "pointer", lineHeight: 1.25 };
const btnLeve = { ...btn, background: "#fff", color: AZUL_MARINHO, border: `1px solid ${CINZA_BORDA}`, fontWeight: 600 };

const dataBr = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? String(d).split("-").reverse().join("/") : "");
const quando = (data, hora) => [dataBr(data), hora ? `às ${hora}` : ""].filter(Boolean).join(" ");

export function SecaoRevistoriaCliente({ token, apiFetch, notify, cadastroId, aoAgendar }) {
  const [estado, setEstado] = useState(null);
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState({ vistoriadorId: "", dataDesejada: "", horarioDesejado: "", observacoes: "", voltarOriginal: true });
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");

  useEffect(() => {
    if (!cadastroId) return undefined;
    let vivo = true;
    setEstado(null); setAberto(false); setErroForm("");
    apiFetch(`/api/clientes/${encodeURIComponent(cadastroId)}/agendar-revistoria`, { token })
      .then((r) => {
        if (!vivo) return;
        setEstado(r);
        setForm({
          vistoriadorId: r?.sugestao?.vistoriadorId || "",
          dataDesejada: r?.sugestao?.dataDesejada || "",
          horarioDesejado: r?.sugestao?.horarioDesejado || "",
          observacoes: "",
          voltarOriginal: !!r?.retornoNoOriginal,
        });
      })
      /* Sem resposta (servidor antigo, sem a rota) a ficha fica como era: sem a seção. */
      .catch(() => { if (vivo) setEstado(null); });
    return () => { vivo = false; };
  }, [cadastroId, apiFetch, token]);

  /* Cadastro sem laudo entregue (ainda na fila ou em campo) não tem o que revisitar: a seção some,
     para a ficha de quem está sendo agendado não ganhar um botão que não serve. */
  if (!estado || estado.situacao === "sem_laudo" || estado.situacao === "nao_se_aplica") return null;

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const retorno = estado.retornoNoOriginal;
  const tecnicos = estado.tecnicos || [];

  const agendar = async () => {
    setErroForm("");
    setSalvando(true);
    try {
      const r = await apiFetch(`/api/clientes/${encodeURIComponent(cadastroId)}/agendar-revistoria`, {
        method: "POST", token,
        body: {
          vistoriadorId: form.vistoriadorId, dataDesejada: form.dataDesejada, horarioDesejado: form.horarioDesejado,
          observacoes: form.observacoes, voltarOriginalParaDataDoLaudo: !!(retorno && form.voltarOriginal),
        },
      });
      notify?.(`Revistoria agendada ✓ Já está na agenda de ${r.tecnicoNome || "o técnico"}`
        + (r.cadastroOriginal ? ` · o cadastro antigo voltou para ${dataBr(r.cadastroOriginal.dataDesejada)}` : ""));
      aoAgendar?.(r);
    } catch (e) {
      setErroForm(e.message || "Não foi possível agendar a revistoria.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 16, minWidth: 0, background: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{ fontWeight: 700, color: AZUL_MARINHO, fontSize: 14.5 }}>
          <RefreshCcw size={15} style={{ verticalAlign: "-2px" }} /> Revistoria
        </div>
        {estado.podeAgendar && !aberto && (
          <button style={btn} onClick={() => setAberto(true)}><CalendarClock size={15} /> Agendar revistoria</button>
        )}
      </div>

      {/* O retorno foi marcado aqui, no cadastro que já tem laudo: é o caso que travava o técnico. */}
      {retorno && estado.podeAgendar && (
        <div style={{ display: "flex", gap: 9, background: "#FFF4E0", border: "1px solid #F3D19C", borderRadius: 10, padding: "10px 12px", marginBottom: 10 }}>
          <AlertTriangle size={16} color={AMBAR} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5, color: "#7A5A1F", lineHeight: 1.5 }}>
            Este cadastro está marcado para <strong>{quando(retorno.dataAtual, retorno.horaAtual)}</strong>, mas o laudo dele é da
            vistoria de <strong>{dataBr(retorno.dataLaudo)}</strong>. Retorno ao imóvel é revistoria: enquanto estiver marcado aqui,
            o técnico vê a vistoria como concluída e não consegue enviar o laudo novo. Agende a revistoria abaixo.
          </div>
        </div>
      )}

      {estado.situacao === "em_andamento" && (
        <div style={{ fontSize: 13, color: "#4a5a70", background: CINZA_CLARO, borderRadius: 10, padding: "9px 12px" }}>
          {estado.emAndamento
            ? <>Revistoria em andamento: <strong>{quando(estado.emAndamento.dataDesejada, estado.emAndamento.horarioDesejado) || "sem data"}</strong>
                {estado.emAndamento.tecnicoNome ? ` · téc. ${estado.emAndamento.tecnicoNome}` : ""}. Outra só depois do laudo dela.</>
            : estado.motivo}
        </div>
      )}

      {estado.podeAgendar && !aberto && !retorno && (
        <div style={{ fontSize: 12.5, color: "#65758b" }}>
          Laudo entregue. Se o cliente precisa de um retorno ao imóvel, agende a revistoria aqui — ela vira um cadastro novo,
          ligado a este, e o técnico parte do laudo anterior.
        </div>
      )}

      {estado.podeAgendar && aberto && (
        <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
          <div>
            <label style={lab}>Técnico</label>
            <select style={inp} value={form.vistoriadorId} onChange={mudar("vistoriadorId")}>
              <option value="">Escolha o técnico</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>{t.nome}{t.role === "gerencia" ? " (Gerência)" : ""}</option>
              ))}
            </select>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
            <div>
              <label style={lab}>Data</label>
              <input type="date" style={inp} value={form.dataDesejada} onChange={mudar("dataDesejada")} />
            </div>
            <div>
              <label style={lab}>Horário</label>
              <input type="time" style={inp} value={form.horarioDesejado} onChange={mudar("horarioDesejado")} />
            </div>
          </div>
          <div>
            <label style={lab}>O que precisa ser revisto</label>
            <textarea style={{ ...inp, minHeight: 64, resize: "vertical" }} value={form.observacoes} onChange={mudar("observacoes")}
              placeholder="Ex.: conferir o rejunte do banheiro e o vazamento da pia que a construtora corrigiu." />
          </div>
          {retorno && (
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, color: AZUL_MARINHO, cursor: "pointer" }}>
              <input type="checkbox" checked={form.voltarOriginal} onChange={mudar("voltarOriginal")} style={{ marginTop: 3 }} />
              <span>
                Voltar este cadastro para a data do laudo ({quando(retorno.dataLaudo, retorno.horaLaudo)}
                {retorno.tecnicoLaudoNome ? `, téc. ${retorno.tecnicoLaudoNome}` : ""})
              </span>
            </label>
          )}
          {erroForm && <div style={{ fontSize: 13, color: VERMELHO }}>{erroForm}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button style={btnLeve} onClick={() => { setAberto(false); setErroForm(""); }} disabled={salvando}>Cancelar</button>
            <button style={{ ...btn, opacity: salvando ? 0.7 : 1 }} onClick={agendar} disabled={salvando}>
              {salvando ? <Loader2 size={15} className="spin" /> : <CalendarClock size={15} />} Agendar revistoria
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: "#8593a8" }}>
            A revistoria entra direto na agenda do técnico como "Agendada"{estado.proximaSeq > 1 ? ` (${estado.proximaSeq}ª revistoria)` : ""}.
          </div>
        </div>
      )}
    </div>
  );
}

export default SecaoRevistoriaCliente;
