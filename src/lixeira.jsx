/* ============================================================
   LIXEIRA — excluir pergunta antes ao servidor, e o que sai pode voltar
   ============================================================
   Até 26/12/2026 excluir era para sempre, e a janela de confirmação não sabia o que ia junto: apagava
   laudo entregue, dinheiro recebido e o arquivo no Google Drive (auditoria). Hoje quem decide é o
   servidor (src/lixeira.js no backend), e aqui moram as três telas que falam com ele:

   - useExclusao: a janela única de excluir cadastro, registro e documento. Antes de perguntar, ela
     mostra o que impede ou o que vai junto. Depois, o recado traz o "Desfazer".
   - JanelaCadastrosDoGrupo: vários cadastros de uma vez (Padronização de empreendimentos), um a um.
   - TelaLixeira: Gerência › Sistema › Lixeira, para restaurar ou apagar de vez.

   Arquivo à parte, como a Rede Nacional: o App.jsx só encaixa e entrega o apiFetch. */
import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, RefreshCcw, RotateCcw, Search, Trash2, X } from "lucide-react";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const VERMELHO = "#C62828";
const AMBAR = "#8a5300";

const overlay = { position: "fixed", inset: 0, background: "rgba(18,51,91,.45)", display: "grid", placeItems: "center", zIndex: 60, padding: "clamp(10px, 3vw, 20px)", overflowY: "auto", overscrollBehavior: "contain" };
const modal = { background: "#fff", borderRadius: 14, padding: "clamp(16px, 4.5vw, 22px)", width: "100%", minWidth: 0 };
const inp = { padding: "9px 11px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 14, outline: "none", background: "#fff", fontFamily: "inherit", minWidth: 0, width: "100%" };
const btn = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 14px", borderRadius: 8, border: "none", background: AZUL_MEDIO, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" };
const btnLeve = { ...btn, background: CINZA_CLARO, color: AZUL_MARINHO };
const lista = { margin: "0 0 12px", paddingLeft: 18, fontSize: 13.5, color: "#2f3e52", lineHeight: 1.55 };

const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const quando = (v, comHora = true) => (v ? new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", ...(comHora ? { hour: "2-digit", minute: "2-digit" } : {}) }) : "");
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const TIPOS = {
  cadastro: { rota: "/api/clientes", titulo: "Excluir cadastro", preso: "Este cadastro não pode ser excluído", feito: "Cadastro excluído", confirmar: "Excluir", rotulo: "Cadastro" },
  registro: { rota: "/api/docs", titulo: "Excluir registro", preso: "Este registro não pode ser excluído", feito: "Registro excluído", confirmar: "Excluir", rotulo: "Registro" },
  documento: { rota: "/api/documentos-art", titulo: "Remover documento", preso: "Este documento não pode ser removido", feito: "Documento removido", confirmar: "Remover", rotulo: "Documento" },
  despesa: { rotulo: "Despesa" },
  comprovante: { rotulo: "Comprovante" },
  receita: { rotulo: "Outra receita" },
};

/* Traz de volta e diz o que mudou enquanto a coisa esteve fora. Devolve a resposta, ou null. */
export async function restaurarDaLixeira({ apiFetch, token, notify, lixeiraId, aoMudar }) {
  try {
    const r = await apiFetch(`/api/lixeira/${lixeiraId}/restaurar`, { method: "POST", token, body: {} });
    notify(["Restaurado ✓", ...(r.avisos || [])].join(" "));
    await aoMudar?.();
    return r;
  } catch (e) { notify(`Não foi possível restaurar: ${e.message}`); return null; }
}

/* O botão do recado "foi para a Lixeira" (ver notify, no App.jsx). */
export const acaoDesfazer = (opcoes) => ({ rotulo: "Desfazer", fazer: () => restaurarDaLixeira(opcoes) });

function Aviso({ children }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, color: AMBAR, background: "#FFF6E8", borderRadius: 8, padding: "8px 10px", marginBottom: 8, lineHeight: 1.45 }}>
      <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} /> <span>{children}</span>
    </div>
  );
}

/* const [pedirExclusao, janelaExclusao] = useExclusao({ … });
     await pedirExclusao("cadastro", id)   → true se saiu
   com {janelaExclusao} uma vez só, no fim do AppInterno. */
export function useExclusao({ apiFetch, token, perfil, notify, aoMudar }) {
  const [alvo, setAlvo] = useState(null); // { tipo, id, conferencia, falha, manter, enviando }
  const resolver = useRef(null);
  const vez = useRef(0); // a resposta de uma janela já fechada não abre a seguinte

  const conferir = async (tipo, id) => {
    const minha = ++vez.current;
    setAlvo({ tipo, id });
    try {
      const conferencia = await apiFetch(`${TIPOS[tipo].rota}/${id}/exclusao`, { token });
      if (vez.current === minha) setAlvo({ tipo, id, conferencia, manter: !!conferencia.taxa?.manter });
    } catch (e) { if (vez.current === minha) setAlvo({ tipo, id, falha: e.message }); }
  };
  const pedirExclusao = (tipo, id) => new Promise((resolve) => { resolver.current?.(false); resolver.current = resolve; conferir(tipo, id); });
  const fechar = (saiu = false) => { vez.current++; setAlvo(null); resolver.current?.(saiu); resolver.current = null; };

  const excluir = async () => {
    const { tipo, id, conferencia, manter } = alvo;
    setAlvo((a) => ({ ...a, enviando: true }));
    try {
      const r = await apiFetch(`${TIPOS[tipo].rota}/${id}${conferencia.taxa ? `?despesa=${manter ? "manter" : "desfazer"}` : ""}`, { method: "DELETE", token });
      fechar(true);
      notify([`${TIPOS[tipo].feito}: foi para a Lixeira.`, ...(r.avisos || [])].join(" "),
        acaoDesfazer({ apiFetch, token, notify, lixeiraId: r.lixeiraId, aoMudar }));
      await aoMudar?.({ tipo, id });
    } catch (e) {
      /* Alguém registrou um pagamento ou mandou o laudo com esta janela aberta. */
      if (e.corpo?.motivos) setAlvo((a) => a && { ...a, enviando: false, conferencia: { ...a.conferencia, pode: false, motivos: e.corpo.motivos } });
      else setAlvo((a) => a && { ...a, enviando: false, falha: e.message });
    }
  };

  if (!alvo) return [pedirExclusao, null];
  const t = TIPOS[alvo.tipo], c = alvo.conferencia, preso = c && !c.pode;
  const janela = (
    <div className="no-print" role="dialog" aria-modal="true" aria-label={t.titulo} style={overlay} onClick={() => !alvo.enviando && fechar()}>
      <div style={{ ...modal, maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
          <AlertTriangle size={20} color={preso ? AMBAR : VERMELHO} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ minWidth: 0 }}>
            <strong style={{ color: AZUL_MARINHO }}>{preso ? t.preso : `${t.titulo}?`}</strong>
            {c && <div style={{ fontSize: 13.5, color: "#4a5a70", marginTop: 3, overflowWrap: "anywhere" }}>{c.titulo}</div>}
          </div>
        </div>

        {!c && !alvo.falha && (
          <p style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#65758b", margin: "0 0 14px" }}>
            <Loader2 size={15} className="spin" /> Conferindo o que está ligado a ele…
          </p>
        )}
        {alvo.falha && <Aviso>{alvo.falha}</Aviso>}

        {preso && (
          <>
            <ul style={lista}>{c.motivos.map((m) => <li key={m}>{m}</li>)}</ul>
            {c.dica && <p style={{ fontSize: 13, color: "#4a5a70", margin: "0 0 14px", lineHeight: 1.5 }}>{c.dica}</p>}
          </>
        )}
        {c?.pode && (
          <>
            {c.leva.length > 0 && (
              <>
                <div style={{ fontSize: 13, fontWeight: 700, color: AZUL_MARINHO, marginBottom: 4 }}>Vai junto:</div>
                <ul style={lista}>{c.leva.map((l) => <li key={l}>{l}</li>)}</ul>
              </>
            )}
            {c.avisos.map((a) => <Aviso key={a}>{a}</Aviso>)}
            {c.taxa && (
              <label style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13.5, color: "#2f3e52", background: CINZA_CLARO, borderRadius: 8, padding: "10px 12px", marginBottom: 10, cursor: "pointer", lineHeight: 1.45 }}>
                <input type="checkbox" checked={alvo.manter} disabled={alvo.enviando} onChange={(e) => setAlvo((a) => ({ ...a, manter: e.target.checked }))} style={{ marginTop: 3, width: 16, height: 16, flexShrink: 0 }} />
                <span>Manter a despesa de <strong>{brl(c.taxa.valor)}</strong> no Financeiro. Marque se a ART/TRT foi emitida e paga de verdade.</span>
              </label>
            )}
            <p style={{ fontSize: 13, color: "#65758b", margin: "4px 0 0", lineHeight: 1.5 }}>
              {perfil === "gerencia"
                ? `Fica ${c.dias} dias em Sistema › Lixeira. Nesse tempo dá para restaurar.`
                : `Fica ${c.dias} dias na Lixeira. Para trazer de volta depois, peça à Gerência.`}
            </p>
          </>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
          <button style={btnLeve} disabled={alvo.enviando} onClick={() => fechar()}>{preso ? "Entendi" : "Cancelar"}</button>
          {alvo.falha && <button style={btn} onClick={() => conferir(alvo.tipo, alvo.id)}><RefreshCcw size={14} /> Tentar de novo</button>}
          {c?.pode && !alvo.falha && (
            <button style={{ ...btn, background: VERMELHO }} disabled={alvo.enviando} onClick={excluir}>
              {alvo.enviando ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />} {t.confirmar}
            </button>
          )}
        </div>
      </div>
    </div>
  );
  return [pedirExclusao, janela];
}

/* Os cadastros de um nome de prédio que não está na lista oficial. Era um botão que apagava todos, com
   pagamento e laudo; agora cada um diz se pode sair, e nenhum vem marcado. */
export function JanelaCadastrosDoGrupo({ apiFetch, token, notify, nome, ids, aoFechar, aoMudar }) {
  const [cadastros, setCadastros] = useState(null);
  const [falha, setFalha] = useState("");
  const [marcados, setMarcados] = useState([]);
  const [feitos, setFeitos] = useState(null); // quantos já foram, enquanto exclui

  const carregar = async () => {
    setFalha("");
    try { setCadastros((await apiFetch("/api/clientes/exclusao/conferir", { method: "POST", token, body: { ids } })).cadastros); }
    catch (e) { setFalha(e.message); }
  };
  useEffect(() => { carregar(); }, []);

  const livres = (cadastros || []).filter((c) => c.pode);
  const trocar = (id) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const mandar = async () => {
    const guardados = [], falhas = [];
    setFeitos(0);
    for (const id of marcados) {
      try { guardados.push((await apiFetch(`/api/clientes/${id}`, { method: "DELETE", token })).lixeiraId); }
      catch (e) { falhas.push(`${cadastros.find((c) => c.id === id)?.nome}: ${e.message}`); }
      setFeitos((n) => n + 1);
    }
    const desfazer = async () => {
      let voltaram = 0;
      for (const lixeiraId of guardados) {
        try { await apiFetch(`/api/lixeira/${lixeiraId}/restaurar`, { method: "POST", token, body: {} }); voltaram++; } catch { /* fica na Lixeira */ }
      }
      notify(voltaram === guardados.length ? `${plural(voltaram, "cadastro restaurado", "cadastros restaurados")} ✓` : `${voltaram} de ${guardados.length} restaurados. Os outros continuam em Sistema › Lixeira.`);
      await aoMudar?.();
    };
    notify([guardados.length ? `${plural(guardados.length, "cadastro foi", "cadastros foram")} para a Lixeira.` : "Nenhum cadastro saiu.", ...falhas].join(" "),
      guardados.length ? { rotulo: "Desfazer", fazer: desfazer } : null);
    aoFechar();
    await aoMudar?.();
  };

  const ocupado = feitos !== null;
  return (
    <div className="no-print" role="dialog" aria-modal="true" aria-label={`Cadastros de ${nome}`} style={overlay} onClick={() => !ocupado && aoFechar()}>
      <div style={{ ...modal, maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 6 }}>
          <strong style={{ flex: 1, color: AZUL_MARINHO, overflowWrap: "anywhere" }}>Cadastros de “{nome}”</strong>
          <button className="icon-btn" aria-label="Fechar" disabled={ocupado} onClick={aoFechar}><X size={16} /></button>
        </div>
        <p style={{ fontSize: 13, color: "#65758b", margin: "0 0 12px", lineHeight: 1.5 }}>
          Marque só o que foi cadastrado por engano. Se o cliente é de verdade e só o nome do prédio está errado, feche e use “Aplicar”.
        </p>
        {falha && <Aviso>{falha}</Aviso>}
        {!cadastros && !falha && <p style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, color: "#65758b" }}><Loader2 size={15} className="spin" /> Conferindo cada cadastro…</p>}
        {cadastros && livres.length === 0 && <Aviso>Nenhum destes pode ser excluído: todos têm pagamento, laudo ou contrato.</Aviso>}
        {cadastros && (
          <div style={{ display: "grid", gap: 6, maxHeight: "52vh", overflowY: "auto" }}>
            {[...cadastros].sort((a, b) => Number(b.pode) - Number(a.pode)).map((c) => (
              <label key={c.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", border: `1px solid ${marcados.includes(c.id) ? VERMELHO : CINZA_BORDA}`, borderRadius: 9, padding: "9px 11px", background: c.pode ? "#fff" : CINZA_CLARO, cursor: c.pode && !ocupado ? "pointer" : "default" }}>
                <input type="checkbox" checked={marcados.includes(c.id)} disabled={!c.pode || ocupado} onChange={() => trocar(c.id)} style={{ marginTop: 3, width: 16, height: 16, flexShrink: 0 }} />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: AZUL_MARINHO, overflowWrap: "anywhere" }}>{c.nome || "(sem nome)"}</span>
                  <span style={{ display: "block", fontSize: 12.5, color: "#65758b" }}>
                    {[c.unidade, c.servico, c.status, c.antigo ? "base antiga" : `cadastrado em ${quando(c.criadoEm, false)}`].filter(Boolean).join(" · ")}
                  </span>
                  {!c.pode && <span style={{ display: "block", fontSize: 12.5, color: AMBAR, marginTop: 2 }}>{c.motivos.join(" ")}</span>}
                </span>
              </label>
            ))}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button style={btnLeve} disabled={ocupado} onClick={aoFechar}>Fechar</button>
          {falha && <button style={btn} onClick={carregar}><RefreshCcw size={14} /> Tentar de novo</button>}
          {livres.length > 0 && (
            <button style={{ ...btn, background: marcados.length ? VERMELHO : "#9aa7b8" }} disabled={!marcados.length || ocupado} onClick={mandar}>
              {ocupado ? <><Loader2 size={14} className="spin" /> {feitos} de {marcados.length}</> : <><Trash2 size={14} /> {marcados.length ? `Mandar ${marcados.length} para a Lixeira` : "Marque quem vai sair"}</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const semAcento = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const FILTROS = [["", "Tudo"], ["cadastro", "Cadastros"], ["registro", "Registros"], ["documento", "Documentos"], ["financeiro", "Financeiro"]];
const DO_FINANCEIRO = ["despesa", "comprovante", "receita"];
const POR_VEZ = 50;

export default function TelaLixeira({ apiFetch, token, notify, aoMudar }) {
  const [dados, setDados] = useState(null);
  const [falha, setFalha] = useState("");
  const [filtro, setFiltro] = useState("");
  const [busca, setBusca] = useState("");
  const [quantos, setQuantos] = useState(POR_VEZ);
  const [mexendo, setMexendo] = useState(null);
  const [apagando, setApagando] = useState(null); // o item que se quer apagar de vez
  const [recado, setRecado] = useState(null); // { titulo, avisos }: o que conferir depois de restaurar

  const carregar = async () => {
    setFalha("");
    try { setDados(await apiFetch("/api/lixeira", { token })); }
    catch (e) { setFalha(e.message); }
  };
  useEffect(() => { carregar(); }, []);
  useEffect(() => { setQuantos(POR_VEZ); }, [filtro, busca]);

  const restaurar = async (item) => {
    setMexendo(item.id); setRecado(null);
    const r = await restaurarDaLixeira({ apiFetch, token, notify: (m) => notify(m), lixeiraId: item.id, aoMudar });
    if (r?.avisos?.length) setRecado({ titulo: item.titulo, avisos: r.avisos });
    await carregar();
    setMexendo(null);
  };
  const apagarDeVez = async (item) => {
    setMexendo(item.id); setApagando(null);
    try {
      const r = await apiFetch(`/api/lixeira/${item.id}`, { method: "DELETE", token });
      notify(["Apagado de vez.", ...(r.avisos || [])].join(" "));
    } catch (e) { notify(`Não foi possível apagar: ${e.message}`); }
    await carregar();
    setMexendo(null);
  };

  const itens = dados?.itens || [];
  const guardados = itens.filter((i) => !i.restauradoEm);
  const restaurados = itens.filter((i) => i.restauradoEm);
  const doFiltro = (i, f) => !f || (f === "financeiro" ? DO_FINANCEIRO.includes(i.tipo) : i.tipo === f);
  const alvo = semAcento(busca.trim());
  const achados = guardados.filter((i) => doFiltro(i, filtro) && (!alvo || semAcento(`${i.titulo} ${i.excluidoPor}`).includes(alvo)));

  return (
    <section style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: "clamp(14px, 4vw, 20px)", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 6, flexWrap: "wrap" }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: CINZA_CLARO, display: "grid", placeItems: "center" }}><Trash2 size={16} color={AZUL_MEDIO} /></div>
        <h3 style={{ margin: 0, fontSize: 16, color: AZUL_MARINHO, flex: 1 }}>Lixeira{guardados.length ? ` (${guardados.length})` : ""}</h3>
        <button style={btnLeve} onClick={carregar}><RefreshCcw size={14} /> Atualizar</button>
      </div>
      <p style={{ fontSize: 13.5, color: "#65758b", margin: "0 0 14px", lineHeight: 1.5 }}>
        O que a equipe exclui fica aqui por {dados?.dias || 90} dias e volta como estava. Depois disso some do sistema.
        O que tem pagamento, laudo ou contrato nem chega aqui: o sistema não deixa excluir.
      </p>

      {recado && (
        <div style={{ border: "1px solid #F0D9A8", background: "#FFF9EC", borderRadius: 10, padding: "11px 13px", marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <strong style={{ flex: 1, fontSize: 13.5, color: AZUL_MARINHO, overflowWrap: "anywhere" }}>Restaurado: {recado.titulo}</strong>
            <button className="icon-btn" aria-label="Fechar aviso" onClick={() => setRecado(null)}><X size={14} /></button>
          </div>
          <ul style={{ ...lista, margin: "6px 0 0", color: AMBAR }}>{recado.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}

      {guardados.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {FILTROS.map(([chave, rotulo]) => {
            const n = guardados.filter((i) => doFiltro(i, chave)).length;
            if (!n && chave) return null;
            const ativo = filtro === chave;
            return (
              <button key={chave} aria-pressed={ativo} onClick={() => setFiltro(chave)}
                style={{ ...btn, padding: "6px 11px", borderRadius: 20, fontSize: 12.5, background: ativo ? AZUL_MARINHO : CINZA_CLARO, color: ativo ? "#fff" : AZUL_MARINHO }}>{rotulo} ({n})</button>
            );
          })}
        </div>
      )}
      {guardados.length > 5 && (
        <div style={{ position: "relative", marginBottom: 12, maxWidth: 420 }}>
          <Search size={15} color="#8593a8" style={{ position: "absolute", left: 10, top: 11 }} />
          <input style={{ ...inp, paddingLeft: 32 }} placeholder="Buscar pelo nome ou por quem excluiu" aria-label="Buscar na Lixeira" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      )}

      {falha && <Aviso>{falha}</Aviso>}
      {!dados && !falha && <p style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, color: "#65758b" }}><Loader2 size={15} className="spin" /> Carregando…</p>}
      {dados && guardados.length === 0 && <p style={{ fontSize: 13.5, color: "#65758b", margin: 0 }}>Nada na Lixeira.</p>}
      {guardados.length > 0 && achados.length === 0 && <p style={{ fontSize: 13.5, color: "#65758b", margin: 0 }}>Nada com essa busca.</p>}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
        {achados.slice(0, quantos).map((i) => (
          <div key={i.id} style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 10, padding: "11px 13px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: AZUL_MEDIO, background: "#EAF2FA", borderRadius: 20, padding: "2px 9px" }}>{TIPOS[i.tipo]?.rotulo || i.tipo}</span>
              <div style={{ fontSize: 14, fontWeight: 700, color: AZUL_MARINHO, marginTop: 5, overflowWrap: "anywhere" }}>{i.titulo}</div>
              <div style={{ fontSize: 12.5, color: "#65758b", marginTop: 2 }}>
                Excluído{i.excluidoPor ? ` por ${i.excluidoPor}` : ""} em {quando(i.excluidoEm)} · some em {quando(i.apagaEm, false)}
              </div>
              {i.leva.length > 0 && <div style={{ fontSize: 12.5, color: "#65758b", marginTop: 2 }}>Foi junto: {i.leva.join("; ")}.</div>}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button style={btn} disabled={!!mexendo} onClick={() => restaurar(i)}>{mexendo === i.id ? <Loader2 size={14} className="spin" /> : <RotateCcw size={14} />} Restaurar</button>
              <button style={{ ...btnLeve, color: VERMELHO }} disabled={!!mexendo} onClick={() => setApagando(i)}>Apagar de vez</button>
            </div>
          </div>
        ))}
      </div>
      {achados.length > quantos && (
        <button style={{ ...btnLeve, marginTop: 12 }} onClick={() => setQuantos((n) => n + POR_VEZ)}>Mostrar mais ({achados.length - quantos})</button>
      )}

      {restaurados.length > 0 && (
        <details style={{ marginTop: 16 }}>
          <summary style={{ fontSize: 13, fontWeight: 700, color: AZUL_MARINHO, cursor: "pointer" }}>Já restaurados ({restaurados.length})</summary>
          <ul style={{ ...lista, marginTop: 8 }}>
            {restaurados.map((i) => (
              <li key={i.id} style={{ overflowWrap: "anywhere" }}>
                {i.titulo}. Excluído{i.excluidoPor ? ` por ${i.excluidoPor}` : ""} em {quando(i.excluidoEm)}, restaurado{i.restauradoPor ? ` por ${i.restauradoPor}` : ""} em {quando(i.restauradoEm)}.
              </li>
            ))}
          </ul>
        </details>
      )}

      {apagando && (
        <div className="no-print" role="dialog" aria-modal="true" aria-label="Apagar de vez" style={overlay} onClick={() => setApagando(null)}>
          <div style={{ ...modal, maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
              <AlertTriangle size={20} color={VERMELHO} style={{ flexShrink: 0 }} /> <strong style={{ color: AZUL_MARINHO }}>Apagar de vez?</strong>
            </div>
            <p style={{ fontSize: 13.5, color: "#4a5a70", margin: "0 0 6px", lineHeight: 1.5, overflowWrap: "anywhere" }}>{apagando.titulo}</p>
            <p style={{ fontSize: 13.5, color: "#4a5a70", margin: "0 0 16px", lineHeight: 1.5 }}>
              Os dados e os arquivos dele no Google Drive somem agora, e não dá para desfazer.{apagando.tipo === "cadastro" ? " Os documentos e registros deste cliente que já estavam na Lixeira vão junto." : ""} Use quando o cliente pedir a exclusão dos dados.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
              <button style={btnLeve} onClick={() => setApagando(null)}>Cancelar</button>
              <button style={{ ...btn, background: VERMELHO }} onClick={() => apagarDeVez(apagando)}><Trash2 size={14} /> Apagar de vez</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
