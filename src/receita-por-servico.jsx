/* ============================================================
   RECEITA POR SERVIÇO — Gerência › Financeiro › Receitas
   ============================================================
   Pedido da Gerência (28/12/2026): ver a receita da vistoria separada da ART/TRT de reforma, cada uma com
   os seus custos. Um painel por serviço, com as mesmas contas e na mesma ordem, para comparar de lado a lado.

   Nenhuma conta de dinheiro nasce aqui: o App.jsx (CardReceitaEstimada) entrega as linhas da tabela
   (empreendimento × serviço, com `meses` dentro) e o painel só soma. É por isso que ele bate com a tabela.

   Cores: a do serviço é sempre RECEITA, vermelho é sempre CUSTO, verde é o que sobra. Os pares que se
   encostam foram conferidos para daltonismo e contraste sobre fundo branco. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCheck, FileCheck2 } from "lucide-react";

const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const TEXTO = "#33445a";
const TEXTO_APOIO = "#5b6b80";
const COR_CUSTO = "#C62828";
const COR_ART = "#C77700";
const COR_LUCRO = "#1B8A6B";

const PAINEIS = {
  vistoria: { titulo: "Vistoria", cor: "#2C75B5", fundo: "#EAF2FB", Icon: ClipboardCheck, um: "vistoria", varios: "vistorias" },
  documentacao: { titulo: "ART/TRT de reforma", cor: "#7A4FB5", fundo: "#F2ECFA", Icon: FileCheck2, um: "documentação", varios: "documentações" },
};
const ALTURA = 150;
const LARGURA_MES = 36;
const OBRAS_DE_INICIO = 6;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const reais = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v, base) => (base > 0 ? `${((v / base) * 100).toFixed(1).replace(".", ",")}%` : "—");
const curto = (v) => (v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : String(v));
const nomeDoMes = (m) => `${MESES[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}`;
const soma = (lista, campo) => lista.reduce((s, x) => s + (x[campo] || 0), 0);

const ESTILOS = `
.rps { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr)); margin-bottom: 18px; }
.rps-numeros { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.rps-rolagem { scrollbar-width: thin; scrollbar-color: #C3CCD8 transparent; }
.rps-mes { border: 0; background: none; padding: 0; font: inherit; min-width: 0; cursor: default; border-radius: 6px; }
.rps-mes:hover, .rps-mes:focus-visible { background: ${CINZA_CLARO}; }
.rps-obra { display: block; width: 100%; border: 0; background: none; font: inherit; text-align: left; padding: 6px; border-radius: 8px; cursor: pointer; }
.rps-obra:hover { background: ${CINZA_CLARO}; }
.rps-link { border: 0; background: none; padding: 6px; font: inherit; font-size: 12.5px; font-weight: 700; color: #2C75B5; cursor: pointer; }
.rps button:focus-visible { outline: 2px solid #2C75B5; outline-offset: 1px; }
`;

/* Meses seguidos, com os vazios no meio: pular o mês sem serviço esconderia a parada. */
export function mesesSeguidos(linhas, anoMaximo = new Date().getFullYear() + 1) {
  const mapa = {};
  let foraDoTempo = 0;
  linhas.forEach((l) => Object.entries(l.meses || {}).forEach(([mes, v]) => {
    const ano = Number(mes.slice(0, 4));
    /* Sem data, ou com o ano digitado errado: um só esticaria o gráfico por décadas. */
    if (!/^\d{4}-\d{2}$/.test(mes) || ano < 2015 || ano > anoMaximo) { foraDoTempo += v.qtd; return; }
    const m = (mapa[mes] ||= { mes, receita: 0, custo: 0, qtd: 0 });
    m.receita += v.receita; m.custo += v.custo; m.qtd += v.qtd;
  }));
  const usados = Object.keys(mapa).sort();
  const meses = [];
  if (usados.length) {
    let [a, m] = usados[0].split("-").map(Number);
    for (let chave = usados[0]; chave <= usados[usados.length - 1];) {
      meses.push(mapa[chave] || { mes: chave, receita: 0, custo: 0, qtd: 0 });
      m += 1; if (m > 12) { m = 1; a += 1; }
      chave = `${a}-${String(m).padStart(2, "0")}`;
    }
  }
  return { meses, foraDoTempo };
}

function escala(maior) {
  const bruto = Math.max(maior, 1) / 3;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((n) => n * base).find((n) => n >= bruto);
  const marcas = [];
  for (let i = 0; i * passo < maior + passo; i += 1) marcas.push(i * passo);
  return marcas;
}

const Amostra = ({ cor }) => <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: cor, flexShrink: 0 }} />;
const Subtitulo = ({ children }) => <h5 style={{ margin: 0, fontSize: 13, color: AZUL_MARINHO }}>{children}</h5>;

function Legenda({ itens }) {
  return (
    <div style={{ display: "flex", gap: "4px 14px", flexWrap: "wrap", fontSize: 12, color: TEXTO_APOIO }}>
      {itens.map(([nome, cor]) => <span key={nome} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Amostra cor={cor} />{nome}</span>)}
    </div>
  );
}

function Numero({ rotulo, valor, apoio }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, color: TEXTO_APOIO }}>{rotulo}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: AZUL_MARINHO, marginTop: 2 }}>{valor}</div>
      {apoio && <div style={{ fontSize: 11.5, color: TEXTO_APOIO, marginTop: 1 }}>{apoio}</div>}
    </div>
  );
}

/* Para onde vai o dinheiro do serviço: cada custo e o que sobra. */
function Composicao({ partes, receita, lucro }) {
  const visiveis = partes.filter((p) => p.valor > 0);
  const base = Math.max(receita, soma(visiveis, "valor"));
  return (
    <div>
      <Subtitulo>Para onde vai a receita</Subtitulo>
      {base > 0 && (
        <div role="img" aria-label={visiveis.map((p) => `${p.nome}: ${reais(p.valor)}, ${pct(p.valor, receita)}`).join("; ")}
          style={{ display: "flex", gap: 2, height: 28, margin: "10px 0" }}>
          {visiveis.map((p) => (
            <div key={p.nome} title={`${p.nome}: ${reais(p.valor)} (${pct(p.valor, receita)})`}
              style={{ flex: `${p.valor} 1 0`, minWidth: 3, background: p.cor, borderRadius: 4, color: "#fff", fontSize: 12, fontWeight: 700, lineHeight: "28px", paddingLeft: p.valor / base > 0.16 ? 8 : 0, whiteSpace: "nowrap" }}>
              {p.valor / base > 0.16 && receita > 0 ? pct(p.valor, receita) : ""}
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gap: 6 }}>
        {partes.map((p) => (
          <div key={p.nome} style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 13, color: TEXTO }}>
            <Amostra cor={p.cor} />
            <span style={{ flex: 1, minWidth: 0 }}>{p.nome}{p.apoio && <span style={{ color: TEXTO_APOIO, fontSize: 12 }}> · {p.apoio}</span>}</span>
            <strong style={{ color: AZUL_MARINHO, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{reais(p.nome === "Lucro" ? lucro : p.valor)}</strong>
          </div>
        ))}
      </div>
      {lucro < 0 && <p style={{ margin: "8px 0 0", fontSize: 12.5, color: COR_CUSTO, fontWeight: 700 }}>Os custos passaram da receita neste recorte.</p>}
    </div>
  );
}

function PorMes({ meses, cor, p }) {
  const [foco, setFoco] = useState(null);
  const rolagem = useRef(null);
  /* Abre no mês mais recente: com anos de base, o começo é o que menos interessa. */
  useEffect(() => { const el = rolagem.current; if (el) el.scrollLeft = el.scrollWidth; }, [meses.length]);
  const marcas = escala(Math.max(...meses.map((m) => Math.max(m.receita, m.custo))));
  const teto = marcas[marcas.length - 1];
  const m = meses.find((x) => x.mes === foco);
  const barra = (valor, fundo) => <span style={{ width: 13, height: `${(Math.max(0, valor) / teto) * 100}%`, minHeight: valor > 0 ? 2 : 0, background: fundo, borderRadius: "4px 4px 0 0" }} />;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "4px 12px", flexWrap: "wrap" }}>
        <Subtitulo>Mês a mês</Subtitulo>
        <Legenda itens={[["Receita", cor], ["Custo", COR_CUSTO]]} />
      </div>
      <p aria-live="polite" style={{ margin: "6px 0 12px", fontSize: 12.5, lineHeight: "18px", minHeight: 36, color: TEXTO }}>
        {m ? <><strong style={{ color: AZUL_MARINHO }}>{nomeDoMes(m.mes)}</strong> · {m.qtd} {m.qtd === 1 ? p.um : p.varios} · receita {reais(m.receita)} · custo {reais(m.custo)} · lucro {reais(m.receita - m.custo)}</>
          : <span style={{ color: TEXTO_APOIO }}>Passe o mouse ou toque num mês para ver os valores.</span>}
      </p>
      <div style={{ display: "flex" }}>
        <div aria-hidden="true" style={{ position: "relative", width: 48, height: ALTURA, flexShrink: 0 }}>
          {marcas.map((v) => <span key={v} style={{ position: "absolute", right: 7, bottom: `calc(${(v / teto) * 100}% - 7px)`, fontSize: 11, lineHeight: "14px", color: TEXTO_APOIO, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{curto(v)}</span>)}
        </div>
        <div ref={rolagem} className="rps-rolagem" style={{ flex: 1, minWidth: 0, overflowX: "auto", overflowY: "hidden" }} onMouseLeave={() => setFoco(null)}>
          <div style={{ position: "relative", minWidth: meses.length * LARGURA_MES }}>
            <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 0, height: ALTURA, pointerEvents: "none" }}>
              {marcas.map((v) => <div key={v} style={{ position: "absolute", left: 0, right: 0, bottom: `${(v / teto) * 100}%`, borderTop: `1px solid ${v === 0 ? "#C3CCD8" : "#E8EDF3"}` }} />)}
            </div>
            <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(${meses.length}, minmax(${LARGURA_MES}px, 1fr))` }}>
              {meses.map((x, i) => (
                <button key={x.mes} type="button" className="rps-mes" onMouseEnter={() => setFoco(x.mes)} onFocus={() => setFoco(x.mes)} onClick={() => setFoco(x.mes)}
                  aria-label={`${nomeDoMes(x.mes)}: receita ${reais(x.receita)}, custo ${reais(x.custo)}`}>
                  <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 2, height: ALTURA }}>
                    {barra(x.receita, cor)}{barra(x.custo, COR_CUSTO)}
                  </span>
                  <span style={{ display: "block", marginTop: 6, fontSize: 11, lineHeight: "14px", color: TEXTO_APOIO }}>
                    {MESES[Number(x.mes.slice(5)) - 1]}
                    <span style={{ display: "block", minHeight: 14 }}>{i === 0 || x.mes.endsWith("-01") ? x.mes.slice(0, 4) : ""}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PorEmpreendimento({ linhas, cor, aoEscolher }) {
  const [todos, setTodos] = useState(false);
  const ordenadas = [...linhas].sort((a, b) => b.total - a.total || b.custo - a.custo);
  const maior = Math.max(1, ...linhas.map((l) => Math.max(l.total, l.custo)));
  const barra = (valor, fundo) => valor > 0 && <span style={{ display: "block", height: 7, width: `${(valor / maior) * 100}%`, minWidth: 3, background: fundo, borderRadius: "0 4px 4px 0" }} />;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "4px 12px", flexWrap: "wrap", marginBottom: 6 }}>
        <Subtitulo>Por empreendimento</Subtitulo>
        <Legenda itens={[["Receita", cor], ["Custo", COR_CUSTO]]} />
      </div>
      <div style={{ margin: "0 -6px" }}>
        {(todos ? ordenadas : ordenadas.slice(0, OBRAS_DE_INICIO)).map((l) => (
          <button key={l.chaveEmp} type="button" className="rps-obra" onClick={() => aoEscolher(l.empreendimento)}
            title={`${l.empreendimento}: receita ${reais(l.total)}, custo ${reais(l.custo)}, lucro ${reais(l.lucro)}. Toque para filtrar.`}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, color: TEXTO }}>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{l.empreendimento}</span>
              <strong style={{ color: AZUL_MARINHO, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{reais(l.total)}</strong>
            </span>
            <span style={{ display: "grid", gap: 2, marginTop: 4 }}>{barra(l.total, cor)}{barra(l.custo, COR_CUSTO)}</span>
          </button>
        ))}
        {linhas.length > OBRAS_DE_INICIO && (
          <button type="button" className="rps-link" onClick={() => setTodos((t) => !t)}>{todos ? `Mostrar só os ${OBRAS_DE_INICIO} primeiros` : `Ver todos (${linhas.length})`}</button>
        )}
      </div>
    </div>
  );
}

function Painel({ servico, linhas, receitaGeral, carregandoCustos, aoEscolher }) {
  const p = PAINEIS[servico];
  const { meses, foraDoTempo } = useMemo(() => mesesSeguidos(linhas), [linhas]);
  const receita = soma(linhas, "total"), custo = soma(linhas, "custo"), qtd = soma(linhas, "qtd");
  const recebido = soma(linhas, "recebido"), custoArt = soma(linhas, "custoArt"), qtdArts = soma(linhas, "qtdArts");
  const lucro = receita - custo;
  const partes = [
    { nome: "Lucro", valor: Math.max(0, lucro), cor: COR_LUCRO, apoio: receita > 0 ? `${pct(lucro, receita)} da receita` : null },
    ...(servico === "vistoria" ? [
      { nome: "Pagamento dos técnicos", valor: custo - custoArt, cor: COR_CUSTO },
      { nome: "ART múltipla de vistoria", valor: custoArt, cor: COR_ART, apoio: qtdArts ? `${qtdArts} ${qtdArts === 1 ? "emitida" : "emitidas"}` : null },
    ] : [{ nome: "Taxa da ART/TRT", valor: custo, cor: COR_CUSTO }]),
  ];
  return (
    <section aria-label={p.titulo} style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, background: "#fff", overflow: "hidden", minWidth: 0 }}>
      <div style={{ background: p.fundo, padding: "16px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: p.cor, display: "grid", placeItems: "center", flexShrink: 0 }}><p.Icon size={18} color="#fff" /></span>
          <div style={{ minWidth: 0 }}>
            <h4 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO }}>{p.titulo}</h4>
            <div style={{ fontSize: 12.5, color: TEXTO_APOIO }}>{qtd} {qtd === 1 ? p.um : p.varios}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: "2px 10px", flexWrap: "wrap", marginTop: 12 }}>
          <span style={{ fontSize: 30, fontWeight: 800, color: AZUL_MARINHO, lineHeight: 1.1 }}>{reais(receita)}</span>
          <span style={{ fontSize: 12.5, color: TEXTO_APOIO }}>de receita{receitaGeral > receita && ` · ${pct(receita, receitaGeral)} do total`}</span>
        </div>
      </div>
      {linhas.length === 0
        ? <p style={{ margin: 0, padding: 18, fontSize: 13, color: TEXTO_APOIO }}>Nenhum serviço deste tipo neste recorte.</p>
        : (
          <div style={{ padding: 18, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 22 }}>
            {carregandoCustos
              ? <p style={{ margin: 0, fontSize: 13, color: TEXTO_APOIO }}>Carregando os custos…</p>
              : <Composicao partes={partes} receita={receita} lucro={lucro} />}
            <div className="rps-numeros">
              <Numero rotulo="Recebido" valor={reais(recebido)} apoio={receita > 0 ? `${pct(recebido, receita)} da receita` : null} />
              <Numero rotulo="A receber" valor={reais(soma(linhas, "aReceber"))} />
              <Numero rotulo="Receita média" valor={qtd ? reais(receita / qtd) : "—"} apoio={`por ${p.um}`} />
              <Numero rotulo="Custo médio" valor={carregandoCustos ? "…" : qtd ? reais(custo / qtd) : "—"} apoio={`por ${p.um}`} />
            </div>
            {!carregandoCustos && meses.length > 1 && (
              <div>
                <PorMes meses={meses} cor={p.cor} p={p} />
                {foraDoTempo > 0 && <p style={{ margin: "6px 0 0", fontSize: 12, color: TEXTO_APOIO }}>{foraDoTempo} {foraDoTempo === 1 ? p.um : p.varios} sem data válida: no total, mas fora deste gráfico.</p>}
              </div>
            )}
            {!carregandoCustos && <PorEmpreendimento linhas={linhas} cor={p.cor} aoEscolher={aoEscolher} />}
          </div>
        )}
    </section>
  );
}

/* linhas: as da tabela, já com a busca e o serviço escolhidos. servicos: quais painéis mostrar. */
export default function ReceitaPorServico({ linhas, servicos = ["vistoria", "documentacao"], carregandoCustos = {}, aoEscolher }) {
  const receitaGeral = soma(linhas, "total");
  return (
    <div className="rps">
      <style>{ESTILOS}</style>
      {servicos.map((s) => (
        <Painel key={s} servico={s} linhas={linhas.filter((l) => l.servico === s)} receitaGeral={receitaGeral}
          carregandoCustos={!!carregandoCustos[s]} aoEscolher={aoEscolher} />
      ))}
    </div>
  );
}
