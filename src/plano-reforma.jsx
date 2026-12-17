/* ============================================================
   PLANO DE REFORMA (ABNT NBR 16280) — o serviço montado a partir do "Atlas Visual do Plano de Reforma"
   ============================================================
   Pedido da Gerência (dez/2026): "iremos vender este serviço, já adiciona ao sistema". Arquivo à
   parte, como os Contratos: o App.jsx só encaixa as telas e entrega o apiFetch (o único caminho para
   a API). Backend em src/plano-reforma.js (rotas) e src/plano-reforma-catalogo.js (as 50 fichas do
   Atlas e as regras do plano).

   O plano é uma entrega a mais do pedido de ART/TRT de reforma (o mesmo cadastro de Documentação):
   - Cliente: PedidoPlanoReforma escolhe as reformas no "Cadastre-se" e no "Vai reformar?";
     MeusPlanosReforma, no portal, acompanha, muda as reformas enquanto o plano está "Recebido" e
     baixa o PDF quando fica pronto.
   - Equipe (Gerência, Documentação e Atendimento, que já cuidam das TRTs de reforma):
     AbaPlanosReforma (lista e editor) e FaixaPlanoNoPedido (a linha do plano no card da ART/TRT).

   Quem decide o que trava a emissão é o servidor (pendências): a tela só mostra. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  HardHat, ClipboardList, ListChecks, Building2, CalendarDays, FileText, Download, Eye, Plus, Trash2, Loader2,
  RefreshCcw, Send, Settings, X, Search, Check, ChevronDown, ChevronUp, AlertTriangle, Info, ShieldCheck,
  ArrowLeft, Save, CopyPlus, MessageCircle, Layers, PenLine, History, Undo2, Truck,
} from "lucide-react";
import { numeroWhatsapp } from "./laudo-whatsapp.jsx";
import { AREA_CLIENTE_URL } from "./links-publicos.js";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const VERDE = "#1B7F4B";
const VERMELHO = "#C62828";
const AMBAR = "#B26A00";
const DOURADO = "#C8A44D";

/* A régua do Atlas, com as cores dele: verde, âmbar, vermelho. */
const NIVEL_VISUAL = {
  simples: { rotulo: "Simples", cor: "#2E7D32", fundo: "#E6F4EA" },
  analise: { rotulo: "Pede análise técnica", cor: AMBAR, fundo: "#FFF4E0" },
  especialista: { rotulo: "Chame o especialista", cor: VERMELHO, fundo: "#FCEAEA" },
};
const STATUS_EQUIPE = {
  solicitado: { rotulo: "Pedido do cliente", cor: AZUL_MEDIO, fundo: "#EAF2FB" },
  em_elaboracao: { rotulo: "Em elaboração", cor: AMBAR, fundo: "#FFF4E0" },
  emitido: { rotulo: "Emitido", cor: VERDE, fundo: "#E6F4EC" },
};
const STATUS_CLIENTE = {
  Recebido: { cor: AZUL_MEDIO, fundo: "#EAF2FB", texto: "Recebemos as reformas que você escolheu. A FN confere tudo, fala com você se precisar e monta o plano para o condomínio." },
  "Em elaboração": { cor: AMBAR, fundo: "#FFF4E0", texto: "A FN está montando o seu plano de reforma." },
  "Em revisão": { cor: AMBAR, fundo: "#FFF4E0", texto: "A FN está atualizando o seu plano. A versão anterior continua aqui para baixar." },
  Pronto: { cor: VERDE, fundo: "#E6F4EC", texto: "O seu plano está pronto. Baixe, confira e entregue ao síndico junto com a ART/TRT da reforma, antes de começar a obra." },
};

const btn = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 14px", borderRadius: 8, border: "none", background: AZUL_MEDIO, color: "#fff", fontSize: 13.5, fontWeight: 700, cursor: "pointer", lineHeight: 1.25, textAlign: "center", fontFamily: "inherit" };
const btnLeve = { ...btn, background: "#fff", color: AZUL_MARINHO, border: `1px solid ${CINZA_BORDA}`, fontWeight: 600 };
const btnPerigo = { ...btnLeve, color: VERMELHO, border: "1px solid #F2C4C4" };
const desligado = (b) => (b ? { opacity: 0.5, cursor: "default" } : {});
const lab = { fontSize: 12, fontWeight: 600, color: "#5a6a80" };
const inp = { padding: "9px 11px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 14, outline: "none", background: "#fff", fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

const ESTILOS = `
  .fnpr-raiz, .fnpr-raiz *, .fnpr-fundo, .fnpr-fundo * { box-sizing: border-box; }
  .fnpr-fundo { position: fixed; inset: 0; background: rgba(10, 25, 45, .5); z-index: 60; display: flex; align-items: flex-start; justify-content: center; padding: 24px 12px; overflow-y: auto; }
  .fnpr-modal { background: #fff; border-radius: 14px; width: 100%; box-shadow: 0 12px 40px rgba(0,0,0,.25); }
  .fnpr-modal-topo { position: sticky; top: 0; background: #fff; z-index: 2; display: flex; align-items: center; gap: 10px; padding: 14px 18px; border-bottom: 1px solid ${CINZA_BORDA}; border-radius: 14px 14px 0 0; }
  .fnpr-grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
  .fnpr-fichas { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; }
  .fnpr-ficha { text-align: left; background: #fff; border: 1.5px solid ${CINZA_BORDA}; border-radius: 10px; padding: 9px 11px; cursor: pointer; display: grid; gap: 5px; font-family: inherit; }
  .fnpr-ficha:hover { border-color: ${AZUL_MEDIO}; }
  .fnpr-ficha[aria-pressed="true"] { border-color: ${AZUL_MEDIO}; background: #EAF2FB; }
  .fnpr-chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
  .fnpr-chip { flex-shrink: 0; white-space: nowrap; padding: 6px 11px; border-radius: 20px; font-size: 12.5px; font-weight: 600; cursor: pointer; font-family: inherit; border: 1px solid ${CINZA_BORDA}; background: #fff; color: ${AZUL_MARINHO}; }
  .fnpr-chip[aria-pressed="true"] { background: ${AZUL_MARINHO}; color: #fff; border-color: ${AZUL_MARINHO}; }
  .fnpr-abas { display: flex; gap: 2px; overflow-x: auto; border-bottom: 1px solid ${CINZA_BORDA}; margin: 0 -18px 16px; padding: 0 12px; }
  .fnpr-aba { flex-shrink: 0; background: none; border: none; border-bottom: 3px solid transparent; padding: 10px 12px; font-size: 13.5px; font-weight: 600; color: #65758b; cursor: pointer; display: flex; align-items: center; gap: 6px; font-family: inherit; white-space: nowrap; }
  .fnpr-aba[aria-selected="true"] { color: ${AZUL_MARINHO}; border-bottom-color: ${AZUL_MEDIO}; }
  .fnpr-frase { font-size: 14px; line-height: 2.1; color: #1a2330; }
  .fnpr-lacuna { display: inline-block; vertical-align: baseline; border: none; border-bottom: 2px solid ${AZUL_MEDIO}; background: #F5F9FD; border-radius: 4px 4px 0 0; padding: 2px 6px; font-size: 14px; font-family: inherit; color: ${AZUL_MARINHO}; font-weight: 600; outline: none; min-width: 5ch; max-width: 100%; }
  .fnpr-lacuna:focus { background: #EAF2FB; }
  .fnpr-lacuna.vazia { border-bottom-color: ${AMBAR}; background: #FFF8EC; font-weight: 500; }
  .fnpr-tabela { width: 100%; border-collapse: collapse; font-size: 13px; }
  .fnpr-tabela th { text-align: left; font-size: 11.5px; color: #5a6a80; padding: 8px; border-bottom: 1px solid ${CINZA_BORDA}; white-space: nowrap; }
  .fnpr-tabela td { padding: 9px 8px; border-bottom: 1px solid ${CINZA_CLARO}; vertical-align: top; }
  .fnpr-barra { position: sticky; bottom: 0; z-index: 5; background: #fff; border-top: 1px solid ${CINZA_BORDA}; margin: 16px -18px -18px; padding: 12px 18px; border-radius: 0 0 14px 14px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; box-shadow: 0 -6px 16px rgba(18, 51, 91, .06); }
  .fnpr-spin { animation: fnpr-gira 1s linear infinite; }
  @keyframes fnpr-gira { to { transform: rotate(360deg); } }
  @media (max-width: 640px) {
    .fnpr-fundo { padding: 0; }
    .fnpr-modal { border-radius: 0; min-height: 100dvh; }
    .fnpr-fichas { grid-template-columns: 1fr; }
    .fnpr-esconde-celular { display: none; }
  }
`;
function Estilos() { return <style>{ESTILOS}</style>; }

/* ---------------- regras pequenas (as mesmas do servidor) ---------------- */
const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const doisDigitos = (n) => String(n).padStart(2, "0");
const fmtReal = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const fmtDataHora = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "");

/* "Substituição do piso de [cômodos], área de [x] m²…" → texto e campos, como no servidor
   (partesDaFrase, src/plano-reforma-catalogo.js). Colchete com " / " traz as opções do Atlas. */
export function partesDaFrase(frase) {
  const partes = [];
  const re = /\[([^\]]+)\]/g;
  let ultimo = 0;
  let campo = 0;
  let m;
  const f = String(frase || "");
  while ((m = re.exec(f))) {
    if (m.index > ultimo) partes.push({ texto: f.slice(ultimo, m.index) });
    const rotulo = m[1].trim();
    partes.push({ campo: campo++, rotulo, opcoes: rotulo.includes(" / ") ? rotulo.split(" / ").map((o) => o.trim()).filter(Boolean) : [] });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < f.length) partes.push({ texto: f.slice(ultimo) });
  return partes;
}
export function fraseDoItem(item, ficha) {
  if (!ficha) return item?.textoLivre || "";
  if (String(item?.textoLivre || "").trim()) return String(item.textoLivre).trim();
  const valores = item?.valores || [];
  return partesDaFrase(ficha.frase).map((p) => (p.campo === undefined ? p.texto : (String(valores[p.campo] || "").trim() || `[${p.rotulo}]`))).join("");
}
const temLacuna = (frase) => /\[[^\]]+\]/.test(frase || "");
const novoId = () => `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/* Documentos das fichas escolhidas, sem repetir; a ART/RRT é o anexo do responsável técnico. */
function documentosDasFichas(itens, fichaPorNumero) {
  const vistos = new Map();
  for (const it of itens || []) {
    const f = fichaPorNumero.get(Number(it.ficha));
    if (!f) continue;
    for (const d of f.documentos || []) {
      if (/^ART( ou RRT)?$/.test(d)) continue;
      const chave = d.toLowerCase();
      if (!vistos.has(chave)) vistos.set(chave, { documento: d, fichas: [] });
      const reg = vistos.get(chave);
      if (!reg.fichas.includes(f.numero)) reg.fichas.push(f.numero);
    }
  }
  return [...vistos.values()];
}
function contagemNiveis(itens, fichaPorNumero) {
  const c = { simples: 0, analise: 0, especialista: 0 };
  for (const it of itens || []) { const f = fichaPorNumero.get(Number(it.ficha)); if (f) c[f.nivel] += 1; }
  return c;
}

/* ---------------- catálogo (uma vez por carga de página) ---------------- */
const cacheCatalogo = {};
export function useCatalogoPlano(apiFetch, token = null) {
  const chave = token ? "completo" : "publico";
  const [catalogo, setCatalogo] = useState(cacheCatalogo[chave] || null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    if (cacheCatalogo[chave]) { setCatalogo(cacheCatalogo[chave]); return undefined; }
    let vivo = true;
    apiFetch(token ? "/api/planos-reforma/catalogo" : "/api/plano-reforma/catalogo", { token })
      .then((r) => { cacheCatalogo[chave] = r; if (vivo) setCatalogo(r); })
      .catch((e) => { if (vivo) setErro(e.message || "Não foi possível carregar as fichas do Atlas."); });
    return () => { vivo = false; };
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const fichaPorNumero = useMemo(() => new Map((catalogo?.fichas || []).map((f) => [f.numero, f])), [catalogo]);
  return { catalogo, erro, fichaPorNumero };
}

/* ---------------- PDF (com o token, sem passar pela URL) ---------------- */
async function buscarBinario({ apiUrl, token, caminho }) {
  let resp;
  try {
    resp = await fetch(`${apiUrl}${caminho}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout?.(90000) });
  } catch {
    throw new Error("Não foi possível falar com o sistema agora. Tente de novo em instantes.");
  }
  if (!resp.ok) {
    let dados = null;
    try { dados = await resp.json(); } catch { /* corpo não-JSON */ }
    throw new Error(dados?.erro || (resp.status >= 500 ? "O sistema não respondeu como deveria. Tente de novo em instantes." : `Erro ${resp.status}`));
  }
  return resp.blob();
}
/* A aba abre ANTES do download: aberta depois de um await, o navegador trata como pop-up. */
async function abrirPdf(obterBlob) {
  const janela = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await obterBlob());
    if (janela) janela.location.href = url; else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) {
    janela?.close();
    throw e;
  }
}

/* ---------------- peças visuais ---------------- */
export function SeloNivel({ nivel, curto = false }) {
  const v = NIVEL_VISUAL[nivel];
  if (!v) return null;
  return (
    <span title={v.rotulo} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: v.fundo, color: v.cor, borderRadius: 20, padding: "2px 9px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: v.cor }} />
      {curto ? v.rotulo.split(" ")[0] : v.rotulo}
    </span>
  );
}
function SeloStatus({ visual, rotulo }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: visual?.fundo || "#EEF1F5", color: visual?.cor || "#5a6a80", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>
      {rotulo}
    </span>
  );
}
function Aviso({ tipo = "info", children, style }) {
  const cores = {
    info: [AZUL_MARINHO, "#EAF2FB", Info], erro: [VERMELHO, "#FDECEC", AlertTriangle],
    alerta: [AMBAR, "#FFF4E0", AlertTriangle], ok: [VERDE, "#E6F4EC", ShieldCheck],
  };
  const [cor, fundo, Icone] = cores[tipo] || cores.info;
  return (
    <div style={{ display: "flex", gap: 9, alignItems: "flex-start", background: fundo, color: cor, borderRadius: 10, padding: "10px 12px", fontSize: 13.5, lineHeight: 1.45, ...style }}>
      <Icone size={17} style={{ flexShrink: 0, marginTop: 1 }} /><div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}
function Caixa({ icon: Icone = HardHat, titulo, acoes, children, style }) {
  return (
    <section className="fnpr-raiz" style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 18, minWidth: 0, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: CINZA_CLARO, display: "grid", placeItems: "center" }}><Icone size={16} color={AZUL_MEDIO} /></div>
        <h3 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO, flex: 1, minWidth: 160 }}>{titulo}</h3>
        {acoes}
      </div>
      {children}
    </section>
  );
}
function Girando({ texto = "Carregando…" }) {
  return <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8593a8", fontSize: 14, padding: "6px 0" }}><Loader2 size={16} className="fnpr-spin" /> {texto}</div>;
}
function Modal({ titulo, subtitulo, largura = 760, onFechar, children }) {
  const fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;
  useEffect(() => {
    const tecla = (e) => { if (e.key === "Escape") fecharRef.current?.(); };
    window.addEventListener("keydown", tecla);
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = anterior; };
  }, []);
  return (
    <div className="fnpr-fundo no-print" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar?.(); }}>
      <Estilos />
      <div className="fnpr-modal" style={{ maxWidth: largura }} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="fnpr-modal-topo">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: AZUL_MARINHO, fontSize: 15.5 }}>{titulo}</div>
            {subtitulo && <div style={{ fontSize: 12.5, color: "#65758b", marginTop: 2 }}>{subtitulo}</div>}
          </div>
          <button onClick={onFechar} aria-label="Fechar" style={{ ...btnLeve, padding: 8 }}><X size={16} /></button>
        </div>
        <div style={{ padding: "16px 18px 20px" }}>{children}</div>
      </div>
    </div>
  );
}
function Campo({ rotulo, children, largo = false, dica }) {
  return (
    <div style={{ display: "grid", gap: 4, gridColumn: largo ? "1 / -1" : undefined, minWidth: 0 }}>
      <label style={lab}>{rotulo}</label>
      {children}
      {dica && <span style={{ fontSize: 11.5, color: "#8593a8", lineHeight: 1.4 }}>{dica}</span>}
    </div>
  );
}
function Marcar({ marcado, onChange, children, desabilitado = false }) {
  return (
    <label style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13.5, color: "#334", cursor: desabilitado ? "default" : "pointer", lineHeight: 1.45 }}>
      <input type="checkbox" checked={!!marcado} disabled={desabilitado} onChange={(e) => onChange(e.target.checked)} style={{ width: 17, height: 17, marginTop: 1, accentColor: AZUL_MEDIO, flexShrink: 0 }} />
      <span>{children}</span>
    </label>
  );
}

/* ============================================================
   Escolher as reformas (cliente e equipe)
   ============================================================ */
function EscolhaReformas({ catalogo, itens, onChange, compacto = false }) {
  const [busca, setBusca] = useState("");
  const [secao, setSecao] = useState(0);
  const escolhidas = new Set((itens || []).map((it) => Number(it.ficha)));
  const termo = semAcento(busca.trim());
  const fichas = (catalogo?.fichas || []).filter((f) =>
    (!secao || f.secao === secao) && (!termo || semAcento(`${f.titulo} ${f.subtitulo}`).includes(termo)));
  const alternar = (f) => {
    if (escolhidas.has(f.numero)) onChange(itens.filter((it) => Number(it.ficha) !== f.numero));
    else onChange([...(itens || []), { id: novoId(), ficha: f.numero, comodo: "", valores: [], textoLivre: "", observacao: "" }]);
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ position: "relative" }}>
        <Search size={15} color="#8593a8" style={{ position: "absolute", left: 11, top: 11 }} />
        <input style={{ ...inp, paddingLeft: 32 }} value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder="Procure a reforma: piso, banheiro, parede, ar-condicionado…" aria-label="Procurar reforma" />
      </div>
      <div className="fnpr-chips" role="group" aria-label="Seções do Atlas">
        <button type="button" className="fnpr-chip" aria-pressed={secao === 0} onClick={() => setSecao(0)}>Todas</button>
        {(catalogo?.secoes || []).map((s) => (
          <button type="button" key={s.id} className="fnpr-chip" aria-pressed={secao === s.id} onClick={() => setSecao(secao === s.id ? 0 : s.id)}>{s.nome}</button>
        ))}
      </div>
      <div className="fnpr-fichas" style={{ maxHeight: compacto ? 330 : 420, overflowY: "auto", paddingRight: 2 }}>
        {fichas.map((f) => {
          const ativa = escolhidas.has(f.numero);
          return (
            <button type="button" key={f.numero} className="fnpr-ficha" aria-pressed={ativa} onClick={() => alternar(f)}>
              <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 18, height: 18, borderRadius: 5, border: `2px solid ${ativa ? AZUL_MEDIO : "#9AA7B8"}`, background: ativa ? AZUL_MEDIO : "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}>
                  {ativa && <Check size={12} color="#fff" strokeWidth={3} />}
                </span>
                <span style={{ fontWeight: 700, fontSize: 13.5, color: AZUL_MARINHO, flex: 1, minWidth: 0 }}>{f.titulo}</span>
                <span style={{ fontSize: 11, color: "#8593a8", fontWeight: 700 }}>{doisDigitos(f.numero)}</span>
              </span>
              <span style={{ fontSize: 12, color: "#65758b", lineHeight: 1.35 }}>{f.subtitulo}</span>
              <span><SeloNivel nivel={f.nivel} /></span>
            </button>
          );
        })}
        {!fichas.length && <div style={{ fontSize: 13, color: "#8593a8", padding: 8 }}>Nenhuma reforma com esse nome. Tente outra palavra ou escolha "Todas".</div>}
      </div>
    </div>
  );
}

/* As reformas já escolhidas, com o cômodo de cada uma. Dois banheiros são duas linhas da mesma ficha. */
function ReformasEscolhidas({ itens, onChange, fichaPorNumero, editavel = true }) {
  if (!itens?.length) return null;
  const mudar = (id, campo, valor) => onChange(itens.map((it) => (it.id === id ? { ...it, [campo]: valor } : it)));
  const repetir = (it) => onChange([...itens, { ...it, id: novoId(), comodo: "" }]);
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {itens.map((it) => {
        const f = fichaPorNumero.get(Number(it.ficha));
        if (!f) return null;
        return (
          <div key={it.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", border: `1px solid ${CINZA_BORDA}`, borderRadius: 10, padding: "7px 9px", background: "#fff" }}>
            <div style={{ flex: "1 1 190px", minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: AZUL_MARINHO }}>{f.titulo}</div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                <SeloNivel nivel={f.nivel} />
              </div>
            </div>
            {editavel ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center", flex: "1 1 240px", minWidth: 0 }}>
                {/* width 0 + flex: sem isso a largura natural do campo (~20 letras) alargava o cartão no celular. */}
                <input style={{ ...inp, flex: "1 1 auto", minWidth: 0, width: 0, padding: "7px 9px", fontSize: 13 }} value={it.comodo || ""} maxLength={120}
                  placeholder="Em qual cômodo? (opcional)" aria-label={`Cômodo de ${f.titulo}`} onChange={(e) => mudar(it.id, "comodo", e.target.value)} />
                <button type="button" title="Mesma reforma em outro cômodo" aria-label="Mesma reforma em outro cômodo" style={{ ...btnLeve, padding: 7, flexShrink: 0 }} onClick={() => repetir(it)}><CopyPlus size={15} /></button>
                <button type="button" title="Tirar" aria-label={`Tirar ${f.titulo}`} style={{ ...btnLeve, padding: 7, color: VERMELHO, flexShrink: 0 }} onClick={() => onChange(itens.filter((x) => x.id !== it.id))}><Trash2 size={15} /></button>
              </div>
            ) : (
              it.comodo ? <span style={{ fontSize: 12.5, color: "#4a5a70" }}>{it.comodo}</span> : null
            )}
          </div>
        );
      })}
    </div>
  );
}

function ParaJuntar({ itens, fichaPorNumero, titulo = "O que você vai precisar juntar" }) {
  const docs = documentosDasFichas(itens, fichaPorNumero);
  if (!docs.length) return null;
  return (
    <div style={{ background: CINZA_CLARO, borderRadius: 10, padding: "10px 12px" }}>
      <div style={{ fontWeight: 700, fontSize: 13, color: AZUL_MARINHO, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}><ListChecks size={15} /> {titulo}</div>
      <div style={{ display: "grid", gap: 3 }}>
        {docs.map((d) => (
          <div key={d.documento} style={{ fontSize: 12.8, color: "#334", display: "flex", gap: 6 }}>
            <span style={{ color: AZUL_MEDIO }}>•</span><span>{d.documento}</span>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11.5, color: "#65758b", marginTop: 6, lineHeight: 1.4 }}>
        A ART/TRT do responsável técnico é a FN quem providencia. Confira também o regulamento interno do condomínio: ele pode pedir algo a mais.
      </div>
    </div>
  );
}

/* ============================================================
   Cliente: pedir o plano (Cadastre-se e "Vai reformar?")
   ============================================================ */
export const PEDIDO_PLANO_VAZIO = { quer: false, itens: [], observacao: "" };
export const pedidoPlanoParaEnvio = (v) => (v?.quer && v.itens?.length
  ? { itens: v.itens.map(({ ficha, comodo }) => ({ ficha, comodo })), observacao: v.observacao || "" }
  : undefined);

export function PedidoPlanoReforma({ apiFetch, valor = PEDIDO_PLANO_VAZIO, onChange, compacto = false }) {
  const { catalogo, fichaPorNumero } = useCatalogoPlano(apiFetch);
  if (!catalogo || !catalogo.oferta?.ativa) return null;
  const v = { ...PEDIDO_PLANO_VAZIO, ...valor };
  const mudar = (campo, x) => onChange({ ...v, [campo]: x });
  const niveis = contagemNiveis(v.itens, fichaPorNumero);
  return (
    <div className="fnpr-raiz" style={{ border: `1.5px solid ${v.quer ? AZUL_MEDIO : CINZA_BORDA}`, borderRadius: 12, overflow: "hidden", background: "#fff" }}>
      <Estilos />
      <button type="button" onClick={() => mudar("quer", !v.quer)} aria-pressed={v.quer}
        style={{ width: "100%", textAlign: "left", display: "flex", gap: 11, alignItems: "flex-start", padding: "12px 14px", border: "none", cursor: "pointer", fontFamily: "inherit", background: v.quer ? "#EAF2FB" : "#FBFCFE" }}>
        <span style={{ width: 20, height: 20, borderRadius: 6, border: `2px solid ${v.quer ? AZUL_MEDIO : "#9AA7B8"}`, background: v.quer ? AZUL_MEDIO : "#fff", display: "grid", placeItems: "center", flexShrink: 0, marginTop: 1 }}>
          {v.quer && <Check size={13} color="#fff" strokeWidth={3} />}
        </span>
        <span style={{ display: "grid", gap: 3, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <HardHat size={16} color={DOURADO} />
            <strong style={{ fontSize: 14, color: AZUL_MARINHO }}>Quero também o Plano de Reforma (NBR 16280)</strong>
          </span>
          <span style={{ fontSize: 12.8, color: "#4a5a70", lineHeight: 1.45 }}>
            É o documento que o condomínio pede antes da obra: o que vai ser feito, como, quando e quem é o responsável.
            Você marca as reformas e a FN monta o plano, pronto para entregar ao síndico.
          </span>
        </span>
      </button>
      {v.quer && (
        <div style={{ padding: "12px 14px 14px", display: "grid", gap: 12, borderTop: `1px solid ${CINZA_BORDA}` }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: AZUL_MARINHO }}>Quais reformas você vai fazer?</div>
          <EscolhaReformas catalogo={catalogo} itens={v.itens} onChange={(x) => mudar("itens", x)} compacto={compacto} />
          {v.itens.length > 0 && (
            <>
              <div style={{ fontSize: 13, fontWeight: 700, color: AZUL_MARINHO }}>
                Você escolheu {v.itens.length} reforma{v.itens.length > 1 ? "s" : ""}
              </div>
              <ReformasEscolhidas itens={v.itens} onChange={(x) => mudar("itens", x)} fichaPorNumero={fichaPorNumero} />
              {niveis.especialista > 0 && (
                <Aviso tipo="alerta">
                  {niveis.especialista === 1 ? "Uma das reformas mexe" : `${niveis.especialista} das reformas mexem`} em estrutura, gás, prumada ou fachada.
                  A FN confere com você o que o condomínio vai exigir e se a parte precisa de outro profissional junto.
                </Aviso>
              )}
              <ParaJuntar itens={v.itens} fichaPorNumero={fichaPorNumero} />
            </>
          )}
          <div style={{ display: "grid", gap: 4 }}>
            <label style={lab} htmlFor="fnpr-obs">Quer contar mais alguma coisa? (opcional)</label>
            <textarea id="fnpr-obs" style={{ ...inp, minHeight: 64, resize: "vertical" }} maxLength={1000} value={v.observacao}
              placeholder="Ex.: quero começar em janeiro; a empresa da obra já está escolhida."
              onChange={(e) => mudar("observacao", e.target.value)} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Cliente: portal — acompanhar, mudar enquanto "Recebido" e baixar
   ============================================================ */
export function MeusPlanosReforma({ token, apiFetch, apiUrl, notify }) {
  const { catalogo, fichaPorNumero } = useCatalogoPlano(apiFetch);
  const [dados, setDados] = useState(null);
  const [editando, setEditando] = useState(null); // { planoId | clienteId, itens, observacao }
  const [enviando, setEnviando] = useState(false);
  const carregar = async () => {
    try { setDados(await apiFetch("/api/meus-planos-reforma", { token })); } catch { setDados({ planos: [], elegiveis: [] }); }
  };
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!dados || !catalogo) return null;
  const planos = dados.planos || [];
  const elegiveis = dados.elegiveis || [];
  if (!planos.length && !elegiveis.length) return null;

  const salvar = async () => {
    if (!editando.itens.length) { notify("Escolha pelo menos uma reforma."); return; }
    setEnviando(true);
    try {
      const corpo = { itens: editando.itens.map(({ ficha, comodo }) => ({ ficha, comodo })), observacao: editando.observacao || "" };
      if (editando.planoId) await apiFetch(`/api/meus-planos-reforma/${editando.planoId}`, { method: "PATCH", token, body: corpo });
      else await apiFetch("/api/meus-planos-reforma", { method: "POST", token, body: { ...corpo, clienteId: editando.clienteId } });
      notify(editando.planoId ? "Reformas atualizadas ✓" : "Pedido do Plano de Reforma enviado ✓ A FN já foi avisada.");
      setEditando(null);
      await carregar();
    } catch (e) { notify(e.message); }
    setEnviando(false);
  };
  const baixar = async (p) => {
    try { await abrirPdf(() => buscarBinario({ apiUrl, token, caminho: `/api/meus-planos-reforma/${p.id}/pdf` })); } catch (e) { notify(e.message); }
  };

  return (
    <Caixa icon={HardHat} titulo="Plano de Reforma (NBR 16280)">
      <Estilos />
      <div style={{ display: "grid", gap: 12 }}>
        {planos.map((p) => {
          const visual = STATUS_CLIENTE[p.status] || STATUS_CLIENTE.Recebido;
          const emEdicao = editando?.planoId === p.id;
          return (
            <div key={p.id} style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: AZUL_MARINHO }}>Plano {p.numero}</div>
                  {p.imovel && <div style={{ fontSize: 12.5, color: "#65758b" }}>{p.imovel}</div>}
                </div>
                <SeloStatus visual={visual} rotulo={p.status} />
              </div>
              <div style={{ fontSize: 13.3, color: "#334", background: visual.fundo, borderRadius: 8, padding: "8px 10px", lineHeight: 1.45 }}>{visual.texto}</div>
              {p.versao > 0 && (
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button type="button" style={btn} onClick={() => baixar(p)}><Download size={15} /> Baixar o plano (PDF)</button>
                  <span style={{ fontSize: 12, color: "#8593a8" }}>{p.versao > 1 ? `versão ${p.versao} · ` : ""}emitido em {fmtDataHora(p.emitidoEm)}</span>
                </div>
              )}
              {emEdicao ? (
                <div style={{ display: "grid", gap: 10 }}>
                  <EscolhaReformas catalogo={catalogo} itens={editando.itens} onChange={(x) => setEditando({ ...editando, itens: x })} compacto />
                  <ReformasEscolhidas itens={editando.itens} onChange={(x) => setEditando({ ...editando, itens: x })} fichaPorNumero={fichaPorNumero} />
                  <textarea style={{ ...inp, minHeight: 60, resize: "vertical" }} maxLength={1000} value={editando.observacao}
                    placeholder="Observações para a FN (opcional)" onChange={(e) => setEditando({ ...editando, observacao: e.target.value })} />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" style={{ ...btn, ...desligado(enviando) }} disabled={enviando} onClick={salvar}>
                      {enviando ? <Loader2 size={15} className="fnpr-spin" /> : <Check size={15} />} Salvar as reformas
                    </button>
                    <button type="button" style={btnLeve} onClick={() => setEditando(null)}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div style={{ ...lab, marginBottom: 6 }}>Reformas do plano</div>
                    <ReformasEscolhidas itens={p.itens} onChange={() => {}} fichaPorNumero={fichaPorNumero} editavel={false} />
                  </div>
                  <ParaJuntar itens={p.itens} fichaPorNumero={fichaPorNumero} />
                  {p.podeEditar && (
                    <div>
                      <button type="button" style={btnLeve} onClick={() => setEditando({ planoId: p.id, itens: p.itens.map((it) => ({ ...it, id: it.id || novoId() })), observacao: p.observacao || "" })}>
                        <PenLine size={14} /> Mudar as reformas
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}

        {elegiveis.map((e) => {
          const pedindo = editando?.clienteId === e.clienteId;
          return (
            <div key={e.clienteId} style={{ border: `1.5px dashed ${AZUL_MEDIO}`, borderRadius: 12, padding: 12, display: "grid", gap: 10, background: "#FBFDFF" }}>
              <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                <HardHat size={18} color={DOURADO} style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: AZUL_MARINHO }}>Inclua o Plano de Reforma no seu pedido de ART/TRT</div>
                  <div style={{ fontSize: 13, color: "#4a5a70", lineHeight: 1.45, marginTop: 2 }}>
                    {e.imovel ? <><strong>{e.imovel}</strong> — </> : null}
                    o condomínio pede o plano antes da obra. Marque as reformas e a FN monta o plano junto com a sua documentação.
                  </div>
                </div>
              </div>
              {pedindo ? (
                <div style={{ display: "grid", gap: 10 }}>
                  <EscolhaReformas catalogo={catalogo} itens={editando.itens} onChange={(x) => setEditando({ ...editando, itens: x })} compacto />
                  <ReformasEscolhidas itens={editando.itens} onChange={(x) => setEditando({ ...editando, itens: x })} fichaPorNumero={fichaPorNumero} />
                  <ParaJuntar itens={editando.itens} fichaPorNumero={fichaPorNumero} />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" style={{ ...btn, ...desligado(enviando) }} disabled={enviando} onClick={salvar}>
                      {enviando ? <Loader2 size={15} className="fnpr-spin" /> : <Send size={15} />} Pedir o Plano de Reforma
                    </button>
                    <button type="button" style={btnLeve} onClick={() => setEditando(null)}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <div><button type="button" style={btn} onClick={() => setEditando({ clienteId: e.clienteId, itens: [], observacao: "" })}><Plus size={15} /> Escolher as reformas</button></div>
              )}
            </div>
          );
        })}
      </div>
    </Caixa>
  );
}

/* ============================================================
   Equipe: a linha do plano dentro do card da ART/TRT de reforma
   ============================================================ */
export function usePlanosReforma(apiFetch, token, ativo = true) {
  const [planos, setPlanos] = useState([]);
  const [carregado, setCarregado] = useState(false);
  const recarregar = async () => {
    try { const r = await apiFetch("/api/planos-reforma", { token }); setPlanos(r.planos || []); } catch { /* sem a lista, o card só não mostra o plano */ }
    setCarregado(true);
  };
  useEffect(() => { if (ativo && token) recarregar(); }, [ativo, token]); // eslint-disable-line react-hooks/exhaustive-deps
  const porCliente = useMemo(() => Object.fromEntries(planos.map((p) => [p.clienteId, p])), [planos]);
  return { planos, porCliente, carregado, recarregar };
}

export function FaixaPlanoNoPedido({ cliente, plano, onAbrir, onIncluir }) {
  const [incluindo, setIncluindo] = useState(false);
  if (!plano && !onIncluir) return null;
  const caixa = { marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${CINZA_BORDA}`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" };
  if (!plano) {
    return (
      <div style={caixa}>
        <HardHat size={16} color="#8593a8" />
        <span style={{ fontSize: 12.5, color: "#4a5a70", flex: 1, minWidth: 200 }}>Sem Plano de Reforma neste pedido. O cliente pediu por telefone ou WhatsApp? Inclua aqui.</span>
        <button type="button" style={{ ...btnLeve, padding: "6px 12px", ...desligado(incluindo) }} disabled={incluindo}
          onClick={async () => { setIncluindo(true); await onIncluir(cliente); setIncluindo(false); }}>
          {incluindo ? <Loader2 size={14} className="fnpr-spin" /> : <Plus size={14} />} Incluir Plano de Reforma
        </button>
      </div>
    );
  }
  const visual = STATUS_EQUIPE[plano.status];
  const n = plano.resumo || {};
  return (
    <div style={caixa}>
      <HardHat size={16} color={DOURADO} />
      <div style={{ flex: 1, minWidth: 200, display: "grid", gap: 3 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 13, color: AZUL_MARINHO }}>Plano de Reforma {plano.numero}</strong>
          <SeloStatus visual={visual} rotulo={visual?.rotulo || plano.status} />
        </div>
        <span style={{ fontSize: 12, color: "#65758b" }}>
          {n.itens || 0} serviço{n.itens === 1 ? "" : "s"}{n.niveis?.especialista ? ` · ${n.niveis.especialista} ${n.niveis.especialista === 1 ? "pede" : "pedem"} especialista` : ""}
          {plano.status !== "emitido" ? " · a documentação só fica pronta com o plano emitido" : ""}
        </span>
      </div>
      <button type="button" style={{ ...btn, padding: "6px 12px" }} onClick={() => onAbrir(plano)}><ClipboardList size={14} /> Abrir plano</button>
    </div>
  );
}

/* ============================================================
   Equipe: a aba "Planos de reforma"
   ============================================================ */
const FILTROS = [["todos", "Todos"], ["solicitado", "Pedidos do cliente"], ["em_elaboracao", "Em elaboração"], ["emitido", "Emitidos"]];

export default function AbaPlanosReforma({ token, apiFetch, apiUrl, notify, perfil, clientes = [], abrirPlanoId = null, aoConsumirAbertura, aoMudarPlanos }) {
  const [lista, setLista] = useState(null);
  const [config, setConfig] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(abrirPlanoId);
  const [novo, setNovo] = useState(false);
  const [configurando, setConfigurando] = useState(false);
  const carregar = async () => {
    try {
      const r = await apiFetch("/api/planos-reforma", { token });
      setLista(r.planos || []);
      setConfig(r.config || null);
    } catch (e) { notify(e.message); setLista([]); }
  };
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (abrirPlanoId) { setAberto(abrirPlanoId); aoConsumirAbertura?.(); } }, [abrirPlanoId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (aberto) {
    return (
      <EditorPlanoReforma planoId={aberto} token={token} apiFetch={apiFetch} apiUrl={apiUrl} notify={notify} perfil={perfil}
        onVoltar={() => { setAberto(null); carregar(); aoMudarPlanos?.(); }} />
    );
  }

  const termo = semAcento(busca.trim());
  const visiveis = (lista || []).filter((p) => (filtro === "todos" || p.status === filtro)
    && (!termo || semAcento(`${p.numero} ${p.cliente.nome} ${p.cliente.empreendimento} ${p.cliente.blocoTorre}`).includes(termo)));
  const contagem = (s) => (lista || []).filter((p) => s === "todos" || p.status === s).length;

  return (
    <div className="fnpr-raiz" style={{ display: "grid", gap: 16 }}>
      <Estilos />
      <Caixa icon={HardHat} titulo="Planos de reforma (ABNT NBR 16280)"
        acoes={(
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {perfil === "gerencia" && <button type="button" style={btnLeve} onClick={() => setConfigurando(true)}><Settings size={15} /> Configurações</button>}
            <button type="button" style={btn} onClick={() => setNovo(true)}><Plus size={15} /> Novo plano</button>
          </div>
        )}>
        <p style={{ fontSize: 13.5, color: "#65758b", margin: "0 0 12px", lineHeight: 1.5 }}>
          O plano é a entrega a mais do pedido de ART/TRT de reforma, montado com as 50 fichas do Atlas Visual. O cliente
          escolhe as reformas no cadastro ou no portal; aqui a equipe completa, confere a prévia e emite. Emitido, o PDF
          aparece no portal do cliente — e o pedido só fica "Documentação pronta" com o plano emitido.
        </p>
        {config && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <SeloStatus visual={config.ofertaAtiva ? { cor: VERDE, fundo: "#E6F4EC" } : { cor: "#5a6a80", fundo: "#EEF1F5" }}
              rotulo={config.ofertaAtiva ? "Oferecido aos clientes" : "Oculto para os clientes"} />
            <SeloStatus visual={{ cor: AZUL_MARINHO, fundo: CINZA_CLARO }}
              rotulo={config.valor != null ? `Valor do plano: ${fmtReal(config.valor)}` : "Sem valor do plano configurado"} />
          </div>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
          <div className="fnpr-chips" style={{ flex: "1 1 320px" }}>
            {FILTROS.map(([k, r]) => (
              <button key={k} type="button" className="fnpr-chip" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{r} ({contagem(k)})</button>
            ))}
          </div>
          <div style={{ position: "relative", flex: "1 1 220px" }}>
            <Search size={15} color="#8593a8" style={{ position: "absolute", left: 11, top: 11 }} />
            <input style={{ ...inp, paddingLeft: 32 }} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Cliente, número ou empreendimento" />
          </div>
          <button type="button" style={{ ...btnLeve, padding: 9 }} title="Atualizar" aria-label="Atualizar" onClick={carregar}><RefreshCcw size={15} /></button>
        </div>
        {lista === null && <Girando />}
        {lista !== null && !visiveis.length && (
          <div style={{ fontSize: 13.5, color: "#8593a8", padding: "10px 0" }}>
            {lista.length ? "Nenhum plano neste filtro." : "Nenhum plano ainda. Quando um cliente pedir o plano no cadastro ou no portal, ele aparece aqui — ou crie um em \"Novo plano\"."}
          </div>
        )}
        <div style={{ display: "grid", gap: 8 }}>
          {visiveis.map((p) => {
            const visual = STATUS_EQUIPE[p.status];
            const n = p.resumo || {};
            return (
              <button type="button" key={p.id} onClick={() => setAberto(p.id)}
                style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: "11px 13px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 14, color: AZUL_MARINHO }}>{p.cliente.nome || "Cliente sem nome"}</strong>
                    <span style={{ fontSize: 12, color: "#8593a8", fontWeight: 700 }}>{p.numero}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#65758b", marginTop: 2 }}>
                    {[p.cliente.empreendimento, p.cliente.blocoTorre, p.cliente.apartamento].filter(Boolean).join(" · ") || "Imóvel não informado"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ fontSize: 12.5, color: "#4a5a70" }}>{n.itens || 0} serviço{n.itens === 1 ? "" : "s"}</span>
                  {n.nivel && <SeloNivel nivel={n.nivel} />}
                </div>
                <div style={{ display: "grid", justifyItems: "end", gap: 3, minWidth: 130 }}>
                  <SeloStatus visual={visual} rotulo={visual?.rotulo || p.status} />
                  <span style={{ fontSize: 11.5, color: "#8593a8" }}>{p.status === "emitido" ? `v${p.versaoAtual} · ${fmtDataHora(p.emitidoEm)}` : `atualizado ${fmtDataHora(p.atualizadoEm)}`}</span>
                </div>
              </button>
            );
          })}
        </div>
      </Caixa>

      {novo && (
        <NovoPlanoModal clientes={clientes} planos={lista || []} apiFetch={apiFetch} token={token} notify={notify}
          onFechar={() => setNovo(false)} onCriado={(id) => { setNovo(false); setAberto(id); aoMudarPlanos?.(); }} />
      )}
      {configurando && (
        <ConfiguracoesPlano apiFetch={apiFetch} token={token} notify={notify}
          onFechar={() => setConfigurando(false)} onSalvo={(c) => { setConfig(c); setConfigurando(false); }} />
      )}
    </div>
  );
}

function NovoPlanoModal({ clientes, planos, apiFetch, token, notify, onFechar, onCriado }) {
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(null);
  const comPlano = new Set(planos.map((p) => p.clienteId));
  const termo = semAcento(busca.trim());
  const pedidos = clientes
    .filter((c) => c.servico === "Documentação ART/TRT" && !["Cancelado", "Cancelamento solicitado"].includes(c.status) && !comPlano.has(c.id))
    .filter((c) => !termo || semAcento(`${c.nome} ${c.empreendimento} ${c.blocoTorre} ${c.cpf}`).includes(termo));
  const criar = async (c) => {
    setCriando(c.id);
    try {
      const r = await apiFetch("/api/planos-reforma", { method: "POST", token, body: { clienteId: c.id } });
      notify(`Plano ${r.plano.numero} criado ✓`);
      onCriado(r.plano.id);
    } catch (e) { notify(e.message); }
    setCriando(null);
  };
  return (
    <Modal titulo="Novo Plano de Reforma" subtitulo="O plano entra num pedido de ART/TRT de reforma. Cliente novo? Cadastre antes o pedido de documentação." onFechar={onFechar} largura={640}>
      <div style={{ display: "grid", gap: 10 }}>
        <input style={inp} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar por nome, CPF ou empreendimento" autoFocus />
        {!pedidos.length && <div style={{ fontSize: 13.5, color: "#8593a8" }}>Nenhum pedido de ART/TRT de reforma sem plano{termo ? " com essa busca" : ""}.</div>}
        {pedidos.slice(0, 40).map((c) => (
          <div key={c.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", border: `1px solid ${CINZA_BORDA}`, borderRadius: 10, padding: "9px 11px" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: AZUL_MARINHO }}>{c.nome}</div>
              <div style={{ fontSize: 12, color: "#65758b" }}>
                {[c.empreendimento, c.blocoTorre].filter(Boolean).join(" · ") || "Imóvel não informado"} · {c.status}
              </div>
            </div>
            {c.status !== "Elaborando" && <SeloStatus visual={{ cor: AMBAR, fundo: "#FFF4E0" }} rotulo="Documentação já entregue" />}
            <button type="button" style={{ ...btn, padding: "6px 12px", ...desligado(!!criando) }} disabled={!!criando} onClick={() => criar(c)}>
              {criando === c.id ? <Loader2 size={14} className="fnpr-spin" /> : <Plus size={14} />} Criar plano
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function ConfiguracoesPlano({ apiFetch, token, notify, onFechar, onSalvo }) {
  const [dados, setDados] = useState(null);
  const [valor, setValor] = useState("");
  const [oferta, setOferta] = useState(true);
  const [rt, setRt] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    apiFetch("/api/plano-reforma/config", { token }).then((r) => {
      setDados(r);
      setValor(r.config.valor != null ? String(r.config.valor).replace(".", ",") : "");
      setOferta(r.config.ofertaAtiva !== false);
      setRt(r.config.responsavelPadraoId || "");
    }).catch((e) => notify(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await apiFetch("/api/plano-reforma/config", { method: "PUT", token, body: { valor, ofertaAtiva: oferta, responsavelPadraoId: rt } });
      notify("Configurações salvas ✓");
      onSalvo(r.config);
    } catch (e) { notify(e.message); }
    setSalvando(false);
  };
  return (
    <Modal titulo="Configurações do Plano de Reforma" onFechar={onFechar} largura={560}>
      {!dados ? <Girando /> : (
        <div style={{ display: "grid", gap: 14 }}>
          <Campo rotulo="Valor do plano (R$)" dica="Entra no pedido no dia em que o plano é pedido e se soma ao preço da documentação na sugestão do Setor de cobrança. Em branco: o Atendimento lança o valor fechado com o cliente.">
            <input style={inp} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="Ex.: 350,00" />
          </Campo>
          <Campo rotulo="Responsável técnico que já vem no plano" dica="Quem tem registro profissional no cadastro da equipe (o mesmo do laudo). Dá para trocar em cada plano.">
            <select style={inp} value={rt} onChange={(e) => setRt(e.target.value)}>
              <option value="">— escolher em cada plano —</option>
              {(dados.responsaveis || []).map((u) => <option key={u.id} value={u.id}>{u.nome}{u.qualificacao ? ` · ${u.qualificacao}` : ""}</option>)}
            </select>
          </Campo>
          <Marcar marcado={oferta} onChange={setOferta}>
            <strong>Oferecer o plano aos clientes</strong> — no "Cadastre-se", no "Vai reformar?" e no portal. Desmarcado, só a equipe inclui o plano num pedido.
          </Marcar>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button type="button" style={btnLeve} onClick={onFechar}>Cancelar</button>
            <button type="button" style={{ ...btn, ...desligado(salvando) }} disabled={salvando} onClick={salvar}>
              {salvando ? <Loader2 size={15} className="fnpr-spin" /> : <Save size={15} />} Salvar
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ============================================================
   Equipe: o editor do plano
   ============================================================ */
const ABAS_EDITOR = [
  ["servicos", "Serviços", Layers],
  ["imovel", "Imóvel e responsáveis", Building2],
  ["sistemas", "Sistemas e anexos", ShieldCheck],
  ["obra", "Obra", Truck],
  ["visita", "Visita técnica", ListChecks],
  ["emitir", "Revisar e emitir", FileText],
];

function EditorPlanoReforma({ planoId, token, apiFetch, apiUrl, notify, perfil, onVoltar }) {
  const { catalogo, fichaPorNumero } = useCatalogoPlano(apiFetch, token);
  const [carga, setCarga] = useState(null); // { plano, versoes, eventos, responsaveis }
  const [itens, setItens] = useState([]);
  const [dados, setDados] = useState(null);
  const [sujo, setSujo] = useState(false);
  const [aba, setAba] = useState("servicos");
  const [salvando, setSalvando] = useState(false);
  const [emitindo, setEmitindo] = useState(false);
  const [adicionando, setAdicionando] = useState(false);
  const [erroCarga, setErroCarga] = useState("");

  const aplicar = (r) => {
    setCarga((atual) => ({ ...(atual || {}), ...r }));
    setItens((r.plano.itens || []).map((it) => ({ ...it })));
    setDados(JSON.parse(JSON.stringify(r.plano.dados)));
    setSujo(false);
  };
  const carregar = async () => {
    try { aplicar(await apiFetch(`/api/planos-reforma/${planoId}`, { token })); } catch (e) { setErroCarga(e.message); }
  };
  useEffect(() => { carregar(); }, [planoId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Sair com alteração não salva pergunta antes — inclusive fechando a aba do navegador. */
  useEffect(() => {
    if (!sujo) return undefined;
    const antes = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", antes);
    return () => window.removeEventListener("beforeunload", antes);
  }, [sujo]);

  if (erroCarga) return <Caixa titulo="Plano de Reforma"><Aviso tipo="erro">{erroCarga}</Aviso><div style={{ marginTop: 12 }}><button type="button" style={btnLeve} onClick={onVoltar}><ArrowLeft size={15} /> Voltar</button></div></Caixa>;
  if (!carga || !dados || !catalogo) return <Caixa titulo="Plano de Reforma"><Girando /></Caixa>;

  const plano = carga.plano;
  const mudarItens = (x) => { setItens(x); setSujo(true); };
  const mudarDados = (parte, valor) => { setDados((d) => ({ ...d, [parte]: valor })); setSujo(true); };

  const salvar = async ({ silencioso = false } = {}) => {
    setSalvando(true);
    try {
      const r = await apiFetch(`/api/planos-reforma/${planoId}`, { method: "PATCH", token, body: { itens, dados, atualizadoEm: plano.atualizadoEm } });
      setCarga((c) => ({ ...c, plano: r.plano }));
      setItens(r.plano.itens);
      setDados(JSON.parse(JSON.stringify(r.plano.dados)));
      setSujo(false);
      if (!silencioso) notify("Plano salvo ✓");
      setSalvando(false);
      return r.plano;
    } catch (e) {
      notify(e.message);
      setSalvando(false);
      return null;
    }
  };
  const previa = async () => {
    if (sujo && !(await salvar({ silencioso: true }))) return;
    try { await abrirPdf(() => buscarBinario({ apiUrl, token, caminho: `/api/planos-reforma/${planoId}/previa` })); } catch (e) { notify(e.message); }
  };
  const baixarVersao = async (versao) => {
    try { await abrirPdf(() => buscarBinario({ apiUrl, token, caminho: `/api/planos-reforma/${planoId}/pdf?versao=${versao}` })); } catch (e) { notify(e.message); }
  };
  const emitir = async () => {
    let atual = plano;
    if (sujo) { atual = await salvar({ silencioso: true }); if (!atual) return; }
    if (!atual.pendencias?.podeEmitir) { setAba("emitir"); notify("Ainda falta preencher o que está em vermelho."); return; }
    const avisos = atual.pendencias.atencao?.length || 0;
    if (!window.confirm(`Emitir o plano ${atual.numero}${atual.versaoAtual ? ` (versão ${atual.versaoAtual + 1})` : ""}?\n\n`
      + "O PDF vai para o portal do cliente e não muda mais — corrigir depois é emitir uma versão nova."
      + (avisos ? `\n\nAinda há ${avisos} aviso(s) em amarelo. Emitir assim mesmo?` : ""))) return;
    setEmitindo(true);
    try {
      const r = await apiFetch(`/api/planos-reforma/${planoId}/emitir`, { method: "POST", token });
      notify(`Plano emitido ✓ — versão ${r.versao} já está no portal do cliente`);
      await carregar();
      setAba("emitir");
    } catch (e) { notify(e.message); }
    setEmitindo(false);
  };
  const voltar = () => {
    if (sujo && !window.confirm("Há alterações não salvas neste plano. Sair sem salvar?")) return;
    onVoltar();
  };
  const excluir = async () => {
    if (!window.confirm(`Tirar o Plano de Reforma ${plano.numero} deste pedido? O pedido de ART/TRT continua; o plano e o valor dele saem.`)) return;
    try { await apiFetch(`/api/planos-reforma/${planoId}`, { method: "DELETE", token }); notify("Plano retirado do pedido"); onVoltar(); } catch (e) { notify(e.message); }
  };

  const visual = STATUS_EQUIPE[plano.status];
  const niveis = contagemNiveis(itens, fichaPorNumero);
  return (
    <div className="fnpr-raiz" style={{ display: "grid", gap: 16 }}>
      <Estilos />
      <section style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 18, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 12 }}>
          <button type="button" style={{ ...btnLeve, padding: 8 }} onClick={voltar} aria-label="Voltar para a lista"><ArrowLeft size={16} /></button>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: 17, color: AZUL_MARINHO }}>{plano.cliente.nome || "Cliente"}</h2>
              <SeloStatus visual={visual} rotulo={visual?.rotulo || plano.status} />
              {plano.versaoAtual > 0 && plano.status !== "emitido" && <SeloStatus visual={{ cor: AMBAR, fundo: "#FFF4E0" }} rotulo={`revisando a v${plano.versaoAtual}`} />}
            </div>
            <div style={{ fontSize: 12.5, color: "#65758b", marginTop: 3 }}>
              {plano.numero} · {[plano.cliente.empreendimento, plano.cliente.blocoTorre, plano.cliente.apartamento].filter(Boolean).join(" · ") || "imóvel não informado"}
              {" · "}{plano.cliente.valorPlano != null ? `valor do plano no pedido: ${fmtReal(plano.cliente.valorPlano)}` : "sem valor do plano no pedido (lance no Setor de cobrança)"}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btnLeve} onClick={previa}><Eye size={15} /> Prévia</button>
            {(plano.status !== "emitido" || sujo) && (
              <button type="button" style={{ ...btn, background: VERDE, ...desligado(emitindo) }} disabled={emitindo} onClick={emitir}>
                {emitindo ? <Loader2 size={15} className="fnpr-spin" /> : <FileText size={15} />} {plano.versaoAtual ? "Emitir nova versão" : "Emitir plano"}
              </button>
            )}
          </div>
        </div>
        {plano.observacaoCliente && <Aviso tipo="info" style={{ marginBottom: 12 }}><strong>O cliente escreveu:</strong> {plano.observacaoCliente}</Aviso>}

        <div className="fnpr-abas" role="tablist">
          {ABAS_EDITOR.map(([k, r, Icone]) => {
            const qtd = k === "servicos" ? itens.length : k === "emitir" ? (plano.pendencias?.obrigatorio?.length || 0) : null;
            return (
              <button type="button" key={k} role="tab" aria-selected={aba === k} className="fnpr-aba" onClick={() => setAba(k)}>
                <Icone size={15} /> {r}
                {qtd ? <span style={{ background: k === "emitir" ? VERMELHO : AZUL_MEDIO, color: "#fff", borderRadius: 10, padding: "0 6px", fontSize: 11, fontWeight: 700 }}>{qtd}</span> : null}
              </button>
            );
          })}
        </div>

        {aba === "servicos" && (
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 13, color: "#4a5a70", flex: 1, minWidth: 220 }}>
                Cada serviço é uma ficha do Atlas. Preencha os espaços da frase — é ela que vai para a seção 4 do plano.
                {niveis.especialista ? <strong style={{ color: VERMELHO }}> {niveis.especialista} serviço(s) pedem especialista.</strong> : null}
              </span>
              <button type="button" style={btnLeve} onClick={() => setAdicionando(true)}><Plus size={15} /> Adicionar serviço</button>
            </div>
            {!itens.length && <Aviso tipo="alerta">Nenhum serviço ainda. Use "Adicionar serviço" e escolha as fichas do Atlas.</Aviso>}
            {itens.map((it, i) => (
              <ItemDoPlano key={it.id} indice={i} item={it} ficha={fichaPorNumero.get(Number(it.ficha))}
                onChange={(novo) => mudarItens(itens.map((x) => (x.id === it.id ? novo : x)))}
                onRemover={() => mudarItens(itens.filter((x) => x.id !== it.id))}
                onRepetir={() => mudarItens([...itens.slice(0, i + 1), { ...it, id: novoId(), comodo: "", origem: "equipe" }, ...itens.slice(i + 1)])}
                onMover={(d) => { const j = i + d; if (j < 0 || j >= itens.length) return; const c = [...itens]; [c[i], c[j]] = [c[j], c[i]]; mudarItens(c); }} />
            ))}
          </div>
        )}

        {aba === "imovel" && (
          <SecaoImovelResponsaveis dados={dados} mudar={mudarDados} responsaveis={carga.responsaveis || []}
            orientacoes={plano.orientacoes} />
        )}
        {aba === "sistemas" && (
          <SecaoSistemasAnexos dados={dados} mudar={mudarDados} itens={itens} catalogo={catalogo} fichaPorNumero={fichaPorNumero} />
        )}
        {aba === "obra" && <SecaoObra dados={dados} mudar={mudarDados} />}
        {aba === "visita" && <SecaoVisita dados={dados} mudar={mudarDados} itens={itens} fichaPorNumero={fichaPorNumero} />}
        {aba === "emitir" && (
          <SecaoEmitir plano={plano} sujo={sujo} versoes={carga.versoes || []} eventos={carga.eventos || []}
            onSalvar={() => salvar()} onPrevia={previa} onEmitir={emitir} emitindo={emitindo} onBaixar={baixarVersao}
            onExcluir={perfil === "gerencia" && !plano.versaoAtual ? excluir : null} />
        )}

        <div className="fnpr-barra">
          <span style={{ flex: 1, minWidth: 180, fontSize: 12.5, color: sujo ? AMBAR : "#8593a8", fontWeight: sujo ? 700 : 500 }}>
            {sujo ? "Alterações não salvas" : `Salvo · ${fmtDataHora(plano.atualizadoEm)}`}
          </span>
          <button type="button" style={{ ...btn, ...desligado(!sujo || salvando) }} disabled={!sujo || salvando} onClick={() => salvar()}>
            {salvando ? <Loader2 size={15} className="fnpr-spin" /> : <Save size={15} />} Salvar
          </button>
        </div>
      </section>

      {adicionando && (
        <Modal titulo="Adicionar serviço ao plano" subtitulo="Escolha as fichas do Atlas. Para a mesma reforma em outro cômodo, adicione e depois use o botão de repetir." onFechar={() => setAdicionando(false)} largura={900}>
          <AdicionarServicos catalogo={catalogo} onAdicionar={(novos) => { mudarItens([...itens, ...novos]); setAdicionando(false); }} />
        </Modal>
      )}
    </div>
  );
}

function AdicionarServicos({ catalogo, onAdicionar }) {
  const [escolhidos, setEscolhidos] = useState([]);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <EscolhaReformas catalogo={catalogo} itens={escolhidos} onChange={setEscolhidos} />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" style={{ ...btn, ...desligado(!escolhidos.length) }} disabled={!escolhidos.length}
          onClick={() => onAdicionar(escolhidos.map((e) => ({ ...e, origem: "equipe" })))}>
          <Plus size={15} /> Adicionar {escolhidos.length || ""} serviço{escolhidos.length === 1 ? "" : "s"}
        </button>
      </div>
    </div>
  );
}

/* A frase da ficha com os colchetes virando campos — preencher é completar a frase, como no modelo
   em Word do Atlas. Opções do Atlas ("preservadas / remanejadas") vêm como sugestão do campo. */
function EditorFrase({ ficha, item, onChange }) {
  const partes = useMemo(() => partesDaFrase(ficha.frase), [ficha.frase]);
  const livre = String(item.textoLivre || "").length > 0;
  const valores = item.valores || [];
  const mudarValor = (i, v) => { const novo = [...valores]; while (novo.length <= i) novo.push(""); novo[i] = v; onChange({ ...item, valores: novo }); };
  if (livre) {
    return (
      <div style={{ display: "grid", gap: 6 }}>
        <textarea style={{ ...inp, minHeight: 90, resize: "vertical", lineHeight: 1.5 }} maxLength={2000} value={item.textoLivre}
          onChange={(e) => onChange({ ...item, textoLivre: e.target.value })} aria-label="Texto do serviço" />
        <div>
          <button type="button" style={{ ...btnLeve, padding: "5px 10px", fontSize: 12.5 }} onClick={() => onChange({ ...item, textoLivre: "" })}>
            <Undo2 size={13} /> Voltar à frase do Atlas
          </button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div className="fnpr-frase">
        {partes.map((p, i) => {
          if (p.campo === undefined) return <span key={i}>{p.texto}</span>;
          const v = valores[p.campo] || "";
          const idLista = p.opcoes.length ? `fnpr-op-${item.id}-${p.campo}` : undefined;
          const largura = Math.min(46, Math.max(6, (v || p.rotulo).length + 2));
          return (
            <React.Fragment key={i}>
              <input className={`fnpr-lacuna${v ? "" : " vazia"}`} style={{ width: `${largura}ch` }} value={v} placeholder={p.rotulo}
                list={idLista} aria-label={p.rotulo} maxLength={200} onChange={(e) => mudarValor(p.campo, e.target.value)} />
              {idLista && <datalist id={idLista}>{p.opcoes.map((o) => <option key={o} value={o} />)}</datalist>}
            </React.Fragment>
          );
        })}
      </div>
      <div>
        <button type="button" style={{ ...btnLeve, padding: "5px 10px", fontSize: 12.5 }}
          onClick={() => onChange({ ...item, textoLivre: fraseDoItem({ ...item, textoLivre: "" }, ficha) })}>
          <PenLine size={13} /> Escrever o texto à mão
        </button>
      </div>
    </div>
  );
}

function ItemDoPlano({ indice, item, ficha, onChange, onRemover, onRepetir, onMover }) {
  const [detalhes, setDetalhes] = useState(false);
  if (!ficha) return <Aviso tipo="erro">Item {indice + 1}: ficha {item.ficha} não existe no Atlas. <button type="button" style={{ ...btnLeve, padding: "3px 8px" }} onClick={onRemover}>Tirar</button></Aviso>;
  const frase = fraseDoItem(item, ficha);
  const pendente = temLacuna(frase);
  const quemAssina = (ficha.quemAssina || []).map((q) => `${q.profissional} → ${q.documento}`).join(" · ");
  return (
    <div style={{ border: `1px solid ${pendente ? "#F0C48A" : CINZA_BORDA}`, borderRadius: 12, padding: 12, display: "grid", gap: 10, background: "#fff" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ width: 34, height: 34, borderRadius: 8, background: AZUL_MARINHO, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>{doisDigitos(ficha.numero)}</div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
            <strong style={{ fontSize: 14.5, color: AZUL_MARINHO }}>{indice + 1}. {ficha.titulo}</strong>
            <SeloNivel nivel={ficha.nivel} />
            {item.origem === "cliente" && <span style={{ fontSize: 11, color: AZUL_MEDIO, fontWeight: 700 }}>escolhido pelo cliente</span>}
          </div>
          <div style={{ fontSize: 12.5, color: "#65758b" }}>{ficha.subtitulo}</div>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button type="button" style={{ ...btnLeve, padding: 6 }} title="Subir" aria-label="Subir" onClick={() => onMover(-1)}><ChevronUp size={15} /></button>
          <button type="button" style={{ ...btnLeve, padding: 6 }} title="Descer" aria-label="Descer" onClick={() => onMover(1)}><ChevronDown size={15} /></button>
          <button type="button" style={{ ...btnLeve, padding: 6 }} title="Mesmo serviço em outro cômodo" aria-label="Repetir em outro cômodo" onClick={onRepetir}><CopyPlus size={15} /></button>
          <button type="button" style={{ ...btnLeve, padding: 6, color: VERMELHO }} title="Tirar do plano" aria-label="Tirar do plano" onClick={onRemover}><Trash2 size={15} /></button>
        </div>
      </div>
      <Campo rotulo="Cômodo">
        <input style={{ ...inp, maxWidth: 360 }} value={item.comodo || ""} maxLength={120} placeholder="Ex.: Banheiro social" onChange={(e) => onChange({ ...item, comodo: e.target.value })} />
      </Campo>
      <div style={{ display: "grid", gap: 4 }}>
        <span style={lab}>Descrição do serviço (vai para o plano)</span>
        <EditorFrase ficha={ficha} item={item} onChange={onChange} />
      </div>
      <div style={{ display: "flex", gap: 7, alignItems: "flex-start", background: "#FFF8EC", color: "#7a5320", borderRadius: 8, padding: "7px 10px", fontSize: 12.8, lineHeight: 1.4 }}>
        <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2, color: AMBAR }} />
        <span><strong>O erro que faz o plano voltar:</strong> {ficha.erro}</span>
      </div>
      <button type="button" onClick={() => setDetalhes(!detalhes)} aria-expanded={detalhes}
        style={{ background: "none", border: "none", padding: 0, color: AZUL_MEDIO, fontWeight: 700, fontSize: 12.5, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontFamily: "inherit", justifySelf: "start" }}>
        {detalhes ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Ficha do Atlas: verificar na visita, documentos, quem assina
      </button>
      {detalhes && (
        <div className="fnpr-grade" style={{ fontSize: 12.8, color: "#334" }}>
          <div>
            <div style={{ ...lab, marginBottom: 4 }}>Verificar na visita</div>
            {ficha.verificar.map((v, i) => <div key={v}>{i + 1}. {v}</div>)}
          </div>
          <div>
            <div style={{ ...lab, marginBottom: 4 }}>Documentos para juntar</div>
            {ficha.documentos.map((d) => <div key={d}>• {d}</div>)}
          </div>
          <div>
            <div style={{ ...lab, marginBottom: 4 }}>Quem assina (Atlas)</div>
            <div>{quemAssina}</div>
            <div style={{ marginTop: 4 }}><strong>Emitir:</strong> {ficha.emitir}</div>
            <div style={{ marginTop: 4, color: "#65758b" }}>Referências: {ficha.normas.join(" · ")}</div>
          </div>
        </div>
      )}
    </div>
  );
}

const RT_VAZIO = { usuarioId: "", nome: "", profissao: "", documentoTipo: "TRT", documentoNumero: "", atividade: "plano de reforma e acompanhamento da execução", parte: "", contato: "" };

function SecaoImovelResponsaveis({ dados, mudar, responsaveis, orientacoes }) {
  const im = dados.imovel;
  const setIm = (k, v) => mudar("imovel", { ...im, [k]: v });
  const rts = dados.responsaveis || [];
  const setRt = (i, k, v) => mudar("responsaveis", rts.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const doUsuario = (i, id) => {
    const u = responsaveis.find((x) => x.id === id);
    if (!u) { setRt(i, "usuarioId", ""); return; }
    mudar("responsaveis", rts.map((r, j) => (j === i ? { ...r, usuarioId: u.id, nome: u.nome, profissao: [u.qualificacao, u.registro && `registro nº ${u.registro}`].filter(Boolean).join(" · ") } : r)));
  };
  const ex = dados.executante;
  const setEx = (k, v) => mudar("executante", { ...ex, [k]: v });
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>1. Identificação do imóvel</h4>
        <div className="fnpr-grade">
          <Campo rotulo="Condomínio *"><input style={inp} value={im.condominio} maxLength={160} onChange={(e) => setIm("condominio", e.target.value)} /></Campo>
          <Campo rotulo="Endereço *" largo><input style={inp} value={im.endereco} maxLength={300} onChange={(e) => setIm("endereco", e.target.value)} placeholder="Rua, número, bairro, cidade e UF" /></Campo>
          <Campo rotulo="Unidade (apto) *"><input style={inp} value={im.unidade} maxLength={160} onChange={(e) => setIm("unidade", e.target.value)} /></Campo>
          <Campo rotulo="Bloco / torre"><input style={inp} value={im.bloco} maxLength={160} onChange={(e) => setIm("bloco", e.target.value)} /></Campo>
          <Campo rotulo="Andar"><input style={inp} value={im.andar} maxLength={20} onChange={(e) => setIm("andar", e.target.value)} /></Campo>
          <Campo rotulo="Proprietário ou responsável *"><input style={inp} value={im.proprietario} maxLength={160} onChange={(e) => setIm("proprietario", e.target.value)} /></Campo>
          <Campo rotulo="Contato"><input style={inp} value={im.contato} maxLength={160} onChange={(e) => setIm("contato", e.target.value)} placeholder="Telefone e e-mail" /></Campo>
        </div>
      </div>

      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <h4 style={{ margin: 0, color: AZUL_MARINHO, fontSize: 14, flex: 1 }}>2. Responsável técnico</h4>
          <button type="button" style={{ ...btnLeve, padding: "6px 11px" }} onClick={() => mudar("responsaveis", [...rts, { ...RT_VAZIO }])}><Plus size={14} /> {rts.length ? "Outro responsável (outra parte da obra)" : "Incluir responsável"}</button>
        </div>
        {orientacoes?.profissionais?.length > 0 && (
          <Aviso tipo="info" style={{ marginBottom: 10 }}>
            <div><strong>O Atlas, para estes serviços:</strong> {orientacoes.profissionais.map((p) => `${p.profissional} → ${p.documento}`).join(" · ")}.</div>
            {orientacoes.emissoesEspeciais?.length > 0 && (
              <div style={{ marginTop: 4 }}>Pedem documento a mais: {orientacoes.emissoesEspeciais.map((e) => `${doisDigitos(e.ficha)} ${e.titulo} (${e.emitir})`).join("; ")}.</div>
            )}
            <div style={{ marginTop: 4, fontSize: 12.5 }}>Quem assina cada parte é decisão do responsável técnico; o plano aceita um quadro por responsável, como pede o modelo.</div>
          </Aviso>
        )}
        {!rts.length && <Aviso tipo="alerta">Inclua o responsável técnico — sem ele o plano não sai.</Aviso>}
        <div style={{ display: "grid", gap: 10 }}>
          {rts.map((r, i) => (
            <div key={i} style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13, color: AZUL_MARINHO, flex: 1 }}>{rts.length > 1 ? `Responsável ${i + 1}` : "Responsável pela reforma"}</strong>
                <button type="button" style={{ ...btnLeve, padding: 6, color: VERMELHO }} title="Tirar" aria-label="Tirar responsável" onClick={() => mudar("responsaveis", rts.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
              </div>
              <div className="fnpr-grade">
                {responsaveis.length > 0 && (
                  <Campo rotulo="Da equipe da FN" dica="Puxa nome, qualificação e registro do cadastro do usuário.">
                    <select style={inp} value={r.usuarioId || ""} onChange={(e) => doUsuario(i, e.target.value)}>
                      <option value="">— digitar à mão —</option>
                      {responsaveis.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                    </select>
                  </Campo>
                )}
                <Campo rotulo="Nome *"><input style={inp} value={r.nome} maxLength={160} onChange={(e) => setRt(i, "nome", e.target.value)} /></Campo>
                <Campo rotulo="Profissão e registro *" largo><input style={inp} value={r.profissao} maxLength={200} onChange={(e) => setRt(i, "profissao", e.target.value)} placeholder="Ex.: Técnico em Edificações · CFT/CRT-03 nº …" /></Campo>
                <Campo rotulo="Documento">
                  <select style={inp} value={r.documentoTipo} onChange={(e) => setRt(i, "documentoTipo", e.target.value)}>
                    <option value="TRT">TRT (técnico — CFT/CRT)</option>
                    <option value="ART">ART (engenheiro — CREA)</option>
                    <option value="RRT">RRT (arquiteto — CAU)</option>
                  </select>
                </Campo>
                <Campo rotulo={`Nº da ${r.documentoTipo} *`}><input style={inp} value={r.documentoNumero} maxLength={60} onChange={(e) => setRt(i, "documentoNumero", e.target.value)} /></Campo>
                <Campo rotulo="Atividade"><input style={inp} value={r.atividade} maxLength={200} onChange={(e) => setRt(i, "atividade", e.target.value)} placeholder="plano de reforma / execução / laudo" /></Campo>
                {rts.length > 1 && <Campo rotulo="Parte da obra"><input style={inp} value={r.parte} maxLength={160} onChange={(e) => setRt(i, "parte", e.target.value)} placeholder="Ex.: gás, estrutura, elétrica" /></Campo>}
                <Campo rotulo="Contato"><input style={inp} value={r.contato} maxLength={160} onChange={(e) => setRt(i, "contato", e.target.value)} /></Campo>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>3. Executante da obra</h4>
        <div className="fnpr-grade">
          <Campo rotulo="Empresa ou profissional"><input style={inp} value={ex.empresa} maxLength={200} onChange={(e) => setEx("empresa", e.target.value)} /></Campo>
          <Campo rotulo="CNPJ ou CPF"><input style={inp} value={ex.documento} maxLength={30} onChange={(e) => setEx("documento", e.target.value)} /></Campo>
          <Campo rotulo="Responsável na obra"><input style={inp} value={ex.responsavelObra} maxLength={200} onChange={(e) => setEx("responsavelObra", e.target.value)} placeholder="Nome e telefone" /></Campo>
          <Campo rotulo="Equipe prevista"><input style={inp} value={ex.equipe} maxLength={200} onChange={(e) => setEx("equipe", e.target.value)} placeholder="Nº de pessoas e funções" /></Campo>
        </div>
      </div>
    </div>
  );
}

function SecaoSistemasAnexos({ dados, mudar, itens, catalogo, fichaPorNumero }) {
  /* Sugestão das fichas: o sistema aparece marcado até a equipe decidir (como o servidor faz). */
  const sugeridos = {};
  for (const it of itens) {
    const f = fichaPorNumero.get(Number(it.ficha));
    for (const s of f?.sistemas || []) { if (!sugeridos[s]) sugeridos[s] = []; if (!sugeridos[s].includes(f.numero)) sugeridos[s].push(f.numero); }
  }
  const sist = dados.sistemas || {};
  const setSist = (id, campo, v) => {
    const atual = sist[id] || { atinge: !!sugeridos[id], tratamento: "" };
    mudar("sistemas", { ...sist, [id]: { ...atual, [campo]: v } });
  };
  const docs = dados.documentos;
  const alternarDoc = (id, v) => mudar("documentos", { ...docs, marcados: v ? [...new Set([...docs.marcados, id])] : docs.marcados.filter((x) => x !== id) });
  const juntar = documentosDasFichas(itens, fichaPorNumero);
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <h4 style={{ margin: "0 0 4px", color: AZUL_MARINHO, fontSize: 14 }}>5. Sistemas da edificação afetados</h4>
        <p style={{ fontSize: 12.8, color: "#65758b", margin: "0 0 10px" }}>Os marcados com "sugerido" vêm dos pontos de risco das fichas escolhidas. Confirme e diga como cada um será protegido.</p>
        <div style={{ display: "grid", gap: 8 }}>
          {catalogo.sistemas.map((s) => {
            const escolha = sist[s.id];
            const atinge = escolha ? escolha.atinge : !!sugeridos[s.id];
            return (
              <div key={s.id} style={{ border: `1px solid ${atinge ? "#BBD3EC" : CINZA_BORDA}`, background: atinge ? "#F7FAFE" : "#fff", borderRadius: 10, padding: "9px 11px", display: "grid", gap: 7 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <Marcar marcado={atinge} onChange={(v) => setSist(s.id, "atinge", v)}><strong style={{ color: AZUL_MARINHO }}>{s.rotulo}</strong></Marcar>
                  {sugeridos[s.id] && !escolha && <span style={{ fontSize: 11.5, color: AZUL_MEDIO, fontWeight: 700 }}>sugerido pelas fichas {sugeridos[s.id].map(doisDigitos).join(", ")}</span>}
                </div>
                {atinge && (
                  <input style={{ ...inp, padding: "7px 9px", fontSize: 13 }} maxLength={400} value={escolha?.tratamento || ""}
                    placeholder="Como será tratado (ex.: sem intervenção, conforme projeto estrutural)" onChange={(e) => setSist(s.id, "tratamento", e.target.value)} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>6. Documentos anexos</h4>
        <div style={{ display: "grid", gap: 7 }}>
          {catalogo.documentosAnexos.map((d) => <Marcar key={d.id} marcado={docs.marcados.includes(d.id)} onChange={(v) => alternarDoc(d.id, v)}>{d.rotulo}</Marcar>)}
          {docs.outros.map((o, i) => (
            <div key={i} style={{ display: "flex", gap: 6 }}>
              <input style={{ ...inp, padding: "7px 9px", fontSize: 13 }} value={o} maxLength={200} onChange={(e) => mudar("documentos", { ...docs, outros: docs.outros.map((x, j) => (j === i ? e.target.value : x)) })} />
              <button type="button" style={{ ...btnLeve, padding: 7, color: VERMELHO }} aria-label="Tirar documento" onClick={() => mudar("documentos", { ...docs, outros: docs.outros.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
            </div>
          ))}
          <div><button type="button" style={{ ...btnLeve, padding: "6px 11px" }} onClick={() => mudar("documentos", { ...docs, outros: [...docs.outros, ""] })}><Plus size={14} /> Outro documento pedido pelo condomínio</button></div>
        </div>
        {juntar.length > 0 && (
          <div style={{ marginTop: 12, background: CINZA_CLARO, borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: AZUL_MARINHO, marginBottom: 6 }}>Pedidos pelas fichas escolhidas</div>
            <div className="fnpr-grade" style={{ gap: 4 }}>
              {juntar.map((d) => <div key={d.documento} style={{ fontSize: 12.8, color: "#334" }}>• {d.documento} <span style={{ color: "#8593a8" }}>({d.fichas.map(doisDigitos).join(", ")})</span></div>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SecaoObra({ dados, mudar }) {
  const ma = dados.materiais; const cr = dados.cronograma; const re = dados.residuos; const se = dados.seguranca;
  const setMa = (k, v) => mudar("materiais", { ...ma, [k]: v });
  const setCr = (k, v) => mudar("cronograma", { ...cr, [k]: v });
  const setRe = (k, v) => mudar("residuos", { ...re, [k]: v });
  const etapas = cr.etapas || [];
  const setEtapa = (i, k, v) => setCr("etapas", etapas.map((e, j) => (j === i ? { ...e, [k]: v } : e)));
  const alternarSeg = (id, v) => mudar("seguranca", { ...se, marcadas: v ? [...new Set([...se.marcadas, id])] : se.marcadas.filter((x) => x !== id) });
  const MEDIDAS = [
    ["protecao", "Proteção das áreas comuns no caminho da obra"], ["epi", "Uso de equipamentos de proteção pela equipe"],
    ["aviso", "Aviso prévio ao condomínio para cortes de água, energia ou gás"], ["isolamento", "Isolamento da área de trabalho e limpeza diária"],
  ];
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>7. Materiais, equipamentos e transporte</h4>
        <div className="fnpr-grade">
          <Campo rotulo="Principais materiais" largo><input style={inp} value={ma.principais} maxLength={400} onChange={(e) => setMa("principais", e.target.value)} placeholder="Ex.: porcelanato 90 × 90 cm, argamassa AC-III, 40 m²" /></Campo>
          <Campo rotulo="Equipamentos"><input style={inp} value={ma.equipamentos} maxLength={400} onChange={(e) => setMa("equipamentos", e.target.value)} placeholder="Ex.: martelete, serra de bancada" /></Campo>
          <Campo rotulo="Transporte no prédio"><input style={inp} value={ma.transporte} maxLength={400} onChange={(e) => setMa("transporte", e.target.value)} placeholder="Elevador de serviço, horários e proteção" /></Campo>
          <Campo rotulo="Armazenamento"><input style={inp} value={ma.armazenamento} maxLength={400} onChange={(e) => setMa("armazenamento", e.target.value)} placeholder="Onde os materiais ficam dentro da unidade" /></Campo>
        </div>
      </div>
      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>8. Cronograma e horários</h4>
        <div className="fnpr-grade">
          <Campo rotulo="Início previsto *"><input type="date" style={inp} value={cr.inicio} onChange={(e) => setCr("inicio", e.target.value)} /></Campo>
          <Campo rotulo="Término previsto *"><input type="date" style={inp} value={cr.termino} onChange={(e) => setCr("termino", e.target.value)} /></Campo>
          <Campo rotulo="Horário de trabalho" dica="Em branco, o plano diz: conforme o regulamento interno do condomínio."><input style={inp} value={cr.horario} maxLength={200} onChange={(e) => setCr("horario", e.target.value)} /></Campo>
          <Campo rotulo="Serviços com ruído"><input style={inp} value={cr.ruido} maxLength={200} onChange={(e) => setCr("ruido", e.target.value)} placeholder="Dias e horários do martelete e da serra" /></Campo>
        </div>
        <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
          {etapas.map((e, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 150px 150px auto", gap: 6, alignItems: "center" }}>
              <input style={{ ...inp, padding: "7px 9px", fontSize: 13 }} value={e.etapa} maxLength={160} placeholder="Etapa (ex.: retirada do piso antigo)" onChange={(ev) => setEtapa(i, "etapa", ev.target.value)} />
              <input type="date" style={{ ...inp, padding: "7px 9px", fontSize: 13 }} value={e.inicio} onChange={(ev) => setEtapa(i, "inicio", ev.target.value)} aria-label="Início da etapa" />
              <input type="date" style={{ ...inp, padding: "7px 9px", fontSize: 13 }} value={e.fim} onChange={(ev) => setEtapa(i, "fim", ev.target.value)} aria-label="Fim da etapa" />
              <button type="button" style={{ ...btnLeve, padding: 7, color: VERMELHO }} aria-label="Tirar etapa" onClick={() => setCr("etapas", etapas.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
            </div>
          ))}
          <div><button type="button" style={{ ...btnLeve, padding: "6px 11px" }} onClick={() => setCr("etapas", [...etapas, { etapa: "", inicio: "", fim: "" }])}><CalendarDays size={14} /> Incluir etapa</button></div>
        </div>
      </div>
      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>9. Resíduos e entulho</h4>
        <div className="fnpr-grade">
          <Campo rotulo="Volume estimado (m³)"><input style={inp} value={re.volume} maxLength={40} onChange={(e) => setRe("volume", e.target.value)} /></Campo>
          <Campo rotulo="Acondicionamento"><input style={inp} value={re.acondicionamento} maxLength={300} onChange={(e) => setRe("acondicionamento", e.target.value)} placeholder="Sacos de ráfia / caçamba" /></Campo>
          <Campo rotulo="Retirada"><input style={inp} value={re.retirada} maxLength={300} onChange={(e) => setRe("retirada", e.target.value)} placeholder="Horário e caminho até a rua" /></Campo>
          <Campo rotulo="Transportador e destino"><input style={inp} value={re.destino} maxLength={300} onChange={(e) => setRe("destino", e.target.value)} placeholder="Empresa licenciada e local de destinação" /></Campo>
        </div>
      </div>
      <div>
        <h4 style={{ margin: "0 0 10px", color: AZUL_MARINHO, fontSize: 14 }}>10. Segurança e convivência</h4>
        <div style={{ display: "grid", gap: 7 }}>
          {MEDIDAS.map(([id, rot]) => (
            <div key={id} style={{ display: "grid", gap: 5 }}>
              <Marcar marcado={se.marcadas.includes(id)} onChange={(v) => alternarSeg(id, v)}>{rot}</Marcar>
              {id === "aviso" && se.marcadas.includes("aviso") && (
                <input style={{ ...inp, padding: "7px 9px", fontSize: 13, marginLeft: 26, width: "calc(100% - 26px)" }} value={se.avisoQuando} maxLength={160}
                  placeholder="Data e horário (ex.: 48 h antes, por e-mail ao síndico)" onChange={(e) => mudar("seguranca", { ...se, avisoQuando: e.target.value })} />
              )}
            </div>
          ))}
          {se.outras.map((o, i) => (
            <div key={i} style={{ display: "flex", gap: 6 }}>
              <input style={{ ...inp, padding: "7px 9px", fontSize: 13 }} value={o} maxLength={200} onChange={(e) => mudar("seguranca", { ...se, outras: se.outras.map((x, j) => (j === i ? e.target.value : x)) })} />
              <button type="button" style={{ ...btnLeve, padding: 7, color: VERMELHO }} aria-label="Tirar medida" onClick={() => mudar("seguranca", { ...se, outras: se.outras.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
            </div>
          ))}
          <div><button type="button" style={{ ...btnLeve, padding: "6px 11px" }} onClick={() => mudar("seguranca", { ...se, outras: [...se.outras, ""] })}><Plus size={14} /> Outra medida exigida pelo condomínio</button></div>
        </div>
      </div>
    </div>
  );
}

/* O "Verificar na visita" de todas as fichas escolhidas, num roteiro só para o técnico. Fica no
   plano (dados.visita) para a equipe ver o que já foi conferido; não vai para o PDF do condomínio. */
function SecaoVisita({ dados, mudar, itens, fichaPorNumero }) {
  const vi = dados.visita;
  const marcar = (chave, v) => {
    const ver = { ...vi.verificados };
    if (v) ver[chave] = true; else delete ver[chave];
    mudar("visita", { ...vi, verificados: ver });
  };
  const total = itens.reduce((n, it) => n + (fichaPorNumero.get(Number(it.ficha))?.verificar?.length || 0), 0);
  const feitos = Object.keys(vi.verificados || {}).filter((k) => itens.some((it) => k.startsWith(`${it.id}-`))).length;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Aviso tipo="info">Roteiro da visita com os pontos de risco de cada ficha do Atlas ({feitos} de {total} conferidos). Fica só no sistema — não vai para o PDF.</Aviso>
      <div className="fnpr-grade">
        <Campo rotulo="Data da visita"><input type="date" style={inp} value={vi.data} onChange={(e) => mudar("visita", { ...vi, data: e.target.value })} /></Campo>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <Marcar marcado={vi.feita} onChange={(v) => mudar("visita", { ...vi, feita: v })}><strong>Visita técnica feita</strong></Marcar>
        </div>
      </div>
      {itens.map((it, i) => {
        const f = fichaPorNumero.get(Number(it.ficha));
        if (!f) return null;
        return (
          <div key={it.id} style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", marginBottom: 7 }}>
              <strong style={{ fontSize: 13.5, color: AZUL_MARINHO }}>{i + 1}. {f.titulo}{it.comodo ? ` — ${it.comodo}` : ""}</strong>
              <SeloNivel nivel={f.nivel} />
            </div>
            <div style={{ display: "grid", gap: 5 }}>
              {f.verificar.map((v, j) => <Marcar key={j} marcado={!!vi.verificados?.[`${it.id}-${j}`]} onChange={(x) => marcar(`${it.id}-${j}`, x)}>{v}</Marcar>)}
            </div>
          </div>
        );
      })}
      <Campo rotulo="Observações da visita">
        <textarea style={{ ...inp, minHeight: 80, resize: "vertical" }} maxLength={1500} value={vi.observacoes} onChange={(e) => mudar("visita", { ...vi, observacoes: e.target.value })} />
      </Campo>
    </div>
  );
}

const ROTULO_EVENTO = {
  criado: "Plano criado", itens_cliente: "Cliente mudou as reformas", editado: "Editado", reaberto: "Reaberto para revisão",
  emitido: "Emitido", baixado: "Cliente baixou o PDF",
};
const ROTULO_ORIGEM = { cadastro: "no cadastro público", portal: "no portal", equipe: "pela equipe" };

function SecaoEmitir({ plano, sujo, versoes, eventos, onSalvar, onPrevia, onEmitir, emitindo, onBaixar, onExcluir }) {
  const pend = plano.pendencias || { obrigatorio: [], atencao: [] };
  const telefone = numeroWhatsapp(plano.cliente.telefone);
  const primeiro = String(plano.cliente.nome || "").trim().split(/\s+/)[0] || "";
  const nome = primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : "";
  const mensagem = `Olá${nome ? `, ${nome}` : ""}! Aqui é a FN Edificações. O seu Plano de Reforma (ABNT NBR 16280), nº ${plano.numero}, está pronto. `
    + `Ele já está na Área do Cliente para baixar, em "Plano de Reforma": ${AREA_CLIENTE_URL} (entre com o seu e-mail). `
    + "Entregue ao síndico junto com a ART/TRT da reforma antes de começar a obra. Qualquer dúvida, é só chamar aqui.";
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {sujo && (
        <Aviso tipo="alerta">
          Há alterações não salvas: a lista abaixo é a do último salvamento.{" "}
          <button type="button" style={{ ...btnLeve, padding: "4px 10px", marginLeft: 4 }} onClick={onSalvar}><Save size={13} /> Salvar e conferir</button>
        </Aviso>
      )}
      {plano.status === "emitido" && !sujo && (
        <Aviso tipo="ok">
          Versão {plano.versaoAtual} emitida e no portal do cliente. Para corrigir, altere o que precisar nas outras abas e salve:
          o plano volta para revisão (o cliente continua com esta versão à mão) e você emite a versão {plano.versaoAtual + 1}.
        </Aviso>
      )}
      {plano.status === "emitido" && !sujo ? null : pend.obrigatorio.length > 0 ? (
        <div style={{ border: "1px solid #F2C4C4", background: "#FDF3F3", borderRadius: 12, padding: "11px 13px" }}>
          <div style={{ fontWeight: 700, color: VERMELHO, fontSize: 13.5, marginBottom: 6, display: "flex", gap: 6, alignItems: "center" }}><AlertTriangle size={15} /> Falta para emitir ({pend.obrigatorio.length})</div>
          {pend.obrigatorio.map((t) => <div key={t} style={{ fontSize: 13, color: "#7a2a2a", lineHeight: 1.5 }}>• {t}</div>)}
        </div>
      ) : (
        <Aviso tipo="ok">Tudo o que é obrigatório está preenchido. Confira a prévia e emita.</Aviso>
      )}
      {!(plano.status === "emitido" && !sujo) && pend.atencao.length > 0 && (
        <div style={{ border: "1px solid #F0D9A8", background: "#FFFAF0", borderRadius: 12, padding: "11px 13px" }}>
          <div style={{ fontWeight: 700, color: AMBAR, fontSize: 13.5, marginBottom: 6 }}>Vale conferir ({pend.atencao.length})</div>
          {pend.atencao.map((t) => <div key={t} style={{ fontSize: 13, color: "#6b4a12", lineHeight: 1.5 }}>• {t}</div>)}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={btnLeve} onClick={onPrevia}><Eye size={15} /> Ver a prévia (PDF)</button>
        {(plano.status !== "emitido" || sujo) && (
          <button type="button" style={{ ...btn, background: VERDE, ...desligado(emitindo || pend.obrigatorio.length > 0) }} disabled={emitindo || pend.obrigatorio.length > 0} onClick={onEmitir}>
            {emitindo ? <Loader2 size={15} className="fnpr-spin" /> : <FileText size={15} />} {plano.versaoAtual ? `Emitir a versão ${plano.versaoAtual + 1}` : "Emitir plano"}
          </button>
        )}
        {onExcluir && <button type="button" style={btnPerigo} onClick={onExcluir}><Trash2 size={15} /> Tirar o plano do pedido</button>}
      </div>

      {versoes.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 8px", color: AZUL_MARINHO, fontSize: 14 }}>Versões emitidas</h4>
          <table className="fnpr-tabela">
            <thead><tr><th>Versão</th><th>Emitida em</th><th className="fnpr-esconde-celular">Por</th><th className="fnpr-esconde-celular">Drive</th><th /></tr></thead>
            <tbody>
              {versoes.map((v) => (
                <tr key={v.versao}>
                  <td><strong>v{v.versao}</strong>{v.versao === plano.versaoAtual ? <span style={{ color: VERDE, fontSize: 11.5, fontWeight: 700 }}> · no portal</span> : null}</td>
                  <td>{fmtDataHora(v.emitidoEm)}</td>
                  <td className="fnpr-esconde-celular">{v.emitidoPorNome || "—"}</td>
                  <td className="fnpr-esconde-celular">{v.noDrive ? "cópia salva" : "—"}</td>
                  <td style={{ textAlign: "right" }}><button type="button" style={{ ...btnLeve, padding: "5px 10px" }} onClick={() => onBaixar(v.versao)}><Download size={14} /> PDF</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {plano.status === "emitido" && (
            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <a href={`https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer"
                style={{ ...btn, background: "#1F8F4E", textDecoration: "none", ...(telefone ? {} : { pointerEvents: "none", opacity: 0.5 }) }}>
                <MessageCircle size={15} /> Avisar o cliente pelo WhatsApp
              </a>
              {!telefone && <span style={{ fontSize: 12, color: "#8593a8" }}>Cadastro sem telefone com DDD.</span>}
            </div>
          )}
        </div>
      )}

      {eventos.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 8px", color: AZUL_MARINHO, fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}><History size={15} /> Histórico</h4>
          <div style={{ display: "grid", gap: 4 }}>
            {eventos.map((e, i) => (
              <div key={i} style={{ fontSize: 12.5, color: "#4a5a70" }}>
                <span style={{ color: "#8593a8" }}>{fmtDataHora(e.criadoEm)}</span> · {ROTULO_EVENTO[e.tipo] || e.tipo}
                {e.tipo === "criado" && e.detalhe?.origem ? ` ${ROTULO_ORIGEM[e.detalhe.origem] || ""}` : ""}
                {e.tipo === "emitido" && e.detalhe?.versao ? ` (v${e.detalhe.versao})` : ""}
                {e.usuarioNome ? ` — ${e.usuarioNome}` : e.papel === "cliente" ? " — cliente" : ""}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
