/* ============================================================
   PRESTAÇÃO DE CONTAS — gráficos do que entrou, PDF, planilha e comprovantes do mês
   ============================================================
   Financeiro › Prestação de contas, só Gerência. Backend em src/prestacao-contas.js e src/comprovante-mp.js.

   Recebe do App.jsx a lista de recebimentos já pronta (linhasDeRecebimento), uma linha por pagamento. Os quatro
   quadros, os gráficos, o PDF, a planilha e o .zip saem dessa lista, e por isso não têm como dar totais diferentes.
   A Conciliação usa daqui a planilha e os comprovantes: é o mesmo arquivo nos dois lugares. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Archive, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import * as Fin from "./financeiro-regras.js";
import { arred, reais } from "./dinheiro.js";
import { buscarBinario, salvarArquivo } from "./contratos.jsx";
import { BotaoComprovante, buscarComprovante } from "./cobranca-mp.jsx";
import { passoDaEscala, porDia, porForma, porMes, resumir } from "./prestacao-contas-regras.js";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const APOIO = "#5a6a80";
const VERDE = "#1B7F4B";
const AMBAR = "#8A5200";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const nomeDoMes = (mes) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;
const mesCurto = (mes) => MESES[Number(mes.slice(5)) - 1].slice(0, 3);
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const vezes = (n) => `${n} ${n === 1 ? "pagamento" : "pagamentos"}`;
const porcento = (v) => `${v.toFixed(2).replace(".", ",")}%`;

/* ================= Os arquivos do mês ================= */
const somar = (linhas, campo) => arred(linhas.reduce((s, l) => s + (Number(l[campo]) || 0), 0));
export function planilhaDeRecebimentos(linhas) {
  const total = { cliente: "TOTAL", valor: somar(linhas, "valor"), taxa: somar(linhas, "taxa"), liquido: somar(linhas, "liquido") };
  return Fin.gerarXlsx([...linhas, total], [
    ["Data do pagamento", (l) => Fin.dataBr(l.data)], ["Cliente", (l) => l.cliente], ["CPF/CNPJ", (l) => Fin.formatarCpfCnpj(l.documento)],
    ["Serviço", (l) => l.servico || ""], ["Empreendimento", (l) => l.empreendimento || ""], ["Forma de recebimento", (l) => l.formaCompleta || ""],
    ["Conta de recebimento", (l) => l.conta || ""], ["Comprovante", (l) => l.comprovante || ""],
    ["Valor recebido", (l) => l.valor], ["Tarifa Mercado Pago", (l) => l.taxa], ["Valor líquido", (l) => l.liquido],
    ["Pagamento no Mercado Pago", (l) => l.ids || ""], ["Origem", (l) => l.origem || ""],
    ["Nota fiscal emitida", (l) => l.nota || ""], ["Data da nota", (l) => Fin.dataBr(l.notaEm)],
    ["Observação", (l) => (l.semData ? "Baixa antiga sem a data do pagamento: a data é a do serviço" : l.semTarifa ? "Tarifa não registrada no sistema: ver no extrato do Mercado Pago" : "")],
  ], "Recebimentos");
}
export const nomeDaPlanilha = (mes) => `recebimentos-fn-${mes}.xlsx`;

/* Os comprovantes do mês, uma pasta por conta: o PDF de cada pagamento do Mercado Pago e os arquivos que a equipe
   anexou nas outras contas. Um por vez: em paralelo o Drive devolve erro de cota. */
export async function comprovantesDoMes({ linhas, rec, apiUrl, token, aoAndar }) {
  const entradas = linhas.filter((l) => l.valor > 0);
  const limpo = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 80);
  const caminho = (l, fim) => `${limpo(l.conta || "Conta não informada")}/${l.data} - ${limpo(l.cliente)} - ${reais(l.valor)} - ${fim}`;
  const lista = [
    ...entradas.filter((l) => l.ids).map((l) => ({ nome: caminho(l, `${l.ids}.pdf`), buscar: () => buscarComprovante({ apiUrl, token, numero: l.ids }) })),
    /* Uma vez por cliente: quem pagou em duas partes no mês teria os mesmos arquivos em dobro. */
    ...[...new Map(entradas.filter((l) => l.clienteId).map((l) => [l.clienteId, l])).values()].flatMap((l) => rec.comprovantesDe(l.clienteId).map((a, i) => ({
      nome: caminho(l, `anexo ${i + 1}${(String(a.nomeArquivo).match(/\.[a-z0-9]{2,5}$/i)?.[0] || (a.mimeType === "application/pdf" ? ".pdf" : ".jpg")).toLowerCase()}`),
      buscar: () => rec.baixar(a),
    }))),
  ];
  const arquivos = [];
  let falhas = 0;
  for (const [i, x] of lista.entries()) {
    aoAndar?.({ feito: i, total: lista.length });
    try { arquivos.push({ caminho: x.nome, dados: new Uint8Array(await (await x.buscar()).arrayBuffer()) }); } catch { falhas += 1; }
  }
  return { arquivos, falhas, total: lista.length };
}

const pdfDoMes = ({ apiUrl, token, mes, linhas }) => buscarBinario({
  apiUrl, token, caminho: "/api/financeiro/prestacao-contas/pdf", method: "POST",
  body: { mes, linhas: linhas.map((l) => ({
    data: l.data, cliente: l.cliente, documento: l.documento, servico: l.servico, empreendimento: l.empreendimento, forma: l.formaCompleta,
    valor: l.valor, taxa: l.taxa, numero: l.ids, nota: l.nota, semData: !!l.semData, semTarifa: !!l.semTarifa,
  })) },
});

/* ================= Gráfico de colunas ================= */
/* Desenhado na largura que a tela tem: com viewBox fixo, no celular as letras encolhiam até não se ler. */
function useLargura() {
  const ref = useRef(null);
  const [largura, setLargura] = useState(640);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return undefined;
    const ver = new ResizeObserver(([e]) => setLargura(Math.max(240, Math.round(e.contentRect.width))));
    ver.observe(ref.current);
    return () => ver.disconnect();
  }, []);
  return [ref, largura];
}
const noEixo = (v) => (v >= 1000 ? `${String(Math.round(v / 100) / 10).replace(".", ",")} mil` : String(Math.round(v * 100) / 100).replace(".", ","));

/* Uma série só: o título do quadro diz o que é, sem legenda. O valor vai escrito no maior e no marcado; o resto
   aparece ao passar o mouse, tocar ou chegar com o teclado, e em "Ver em tabela". */
function Colunas({ itens, valorDe, descricao, noRodape, detalhe, marcado, aoEscolher, altura = 230 }) {
  const [ref, L] = useLargura();
  const [foco, setFoco] = useState(null);
  const esq = 48, topo = 22, base = 26, util = altura - topo - base;
  const valores = itens.map(valorDe), maior = Math.max(0, ...valores);
  const passo = passoDaEscala(maior), faixas = Math.max(1, Math.ceil(maior / passo - 1e-9));
  const y = (v) => topo + util - (v / (passo * faixas)) * util;
  const faixa = (L - esq) / itens.length, larguraBarra = Math.max(3, Math.min(24, faixa * 0.62));
  const centro = (i) => esq + faixa * i + faixa / 2;
  const iMaior = valores.indexOf(maior), iMarcado = itens.findIndex((x) => x.id === marcado);
  /* Dois valores escritos lado a lado se atropelam: fica o do marcado. */
  const escritos = [iMarcado, iMaior].filter((i, k, todos) => i >= 0 && valores[i] > 0 && (k === 0 || todos[0] < 0 || !(valores[todos[0]] > 0) || Math.abs(i - todos[0]) * faixa > 74));
  const ancora = (x) => (x < esq + 34 ? "start" : x > L - 34 ? "end" : "middle");
  const barra = (v, x) => {
    const alto = y(0) - y(v), r = Math.min(4, alto, larguraBarra / 2), a = x - larguraBarra / 2, b = x + larguraBarra / 2;
    return `M${a},${y(0)} V${y(v) + r} Q${a},${y(v)} ${a + r},${y(v)} H${b - r} Q${b},${y(v)} ${b},${y(v) + r} V${y(0)} Z`;
  };
  return (
    <div ref={ref} style={{ position: "relative", minWidth: 0 }}>
      <svg width={L} height={altura} style={{ display: "block", maxWidth: "100%" }} role={aoEscolher ? "group" : "img"} aria-label={descricao} onMouseLeave={() => setFoco(null)}>
        {Array.from({ length: faixas + 1 }, (_, k) => (
          <g key={k}>
            <line x1={esq} x2={L} y1={y(passo * k)} y2={y(passo * k)} stroke={k ? "#E8EDF3" : "#C3CCD8"} strokeWidth="1" />
            <text x={esq - 8} y={y(passo * k) + 4} textAnchor="end" fontSize="11" fill={APOIO} style={{ fontVariantNumeric: "tabular-nums" }}>{noEixo(passo * k)}</text>
          </g>
        ))}
        {itens.map((item, i) => (
          <g key={item.id}>
            {(foco === i || iMarcado === i) && <rect x={centro(i) - faixa / 2 + 1} y={topo - 18} width={Math.max(2, faixa - 2)} height={util + 18} fill={CINZA_CLARO} rx="4" />}
            {valores[i] > 0 && <path d={barra(valores[i], centro(i))} fill={AZUL_MEDIO} />}
            {escritos.includes(i) && <text x={ancora(centro(i)) === "middle" ? centro(i) : centro(i) + (ancora(centro(i)) === "start" ? -larguraBarra / 2 : larguraBarra / 2)} y={y(valores[i]) - 6} textAnchor={ancora(centro(i))} fontSize="11" fontWeight="700" fill={AZUL_MARINHO}>{reais(valores[i])}</text>}
            {noRodape(item, i, faixa) && <text x={centro(i)} y={altura - 8} textAnchor="middle" fontSize="11" fontWeight={iMarcado === i ? 700 : 400} fill={iMarcado === i ? AZUL_MARINHO : APOIO}>{noRodape(item, i, faixa)}</text>}
            {/* O alvo é a faixa inteira, maior que a coluna: no celular a coluna tem poucos pontos de largura. */}
            <rect x={centro(i) - faixa / 2} y={0} width={faixa} height={altura} fill="transparent"
              onMouseEnter={() => setFoco(i)} onClick={() => { setFoco(i); aoEscolher?.(item.id); }}
              {...(aoEscolher ? {
                tabIndex: 0, role: "button", "aria-pressed": iMarcado === i, "aria-label": `${detalhe(item).titulo}: ${reais(valores[i])}`,
                onFocus: () => setFoco(i), onBlur: () => setFoco(null),
                onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aoEscolher(item.id); } },
              } : {})}
              style={{ cursor: aoEscolher ? "pointer" : "default", outlineOffset: -2 }} />
          </g>
        ))}
      </svg>
      {foco != null && itens[foco] && (
        <div style={{
          position: "absolute", top: 0, left: Math.min(Math.max(0, centro(foco) - 95), Math.max(0, L - 190)), width: 190, boxSizing: "border-box", pointerEvents: "none", zIndex: 2,
          background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 10, padding: "8px 11px", boxShadow: "0 6px 18px rgba(18,51,91,.12)", fontSize: 12.5, color: "#2b3a4f", lineHeight: 1.5,
        }}>
          <div style={{ fontWeight: 700, color: AZUL_MARINHO }}>{detalhe(itens[foco]).titulo}</div>
          {detalhe(itens[foco]).linhas.map((l) => <div key={l}>{l}</div>)}
        </div>
      )}
    </div>
  );
}

const th = { textAlign: "left", padding: "7px 9px", color: AZUL_MARINHO, borderBottom: `2px solid ${CINZA_BORDA}`, whiteSpace: "nowrap", fontSize: 12.5 };
const td = { padding: "7px 9px", borderBottom: `1px solid ${CINZA_BORDA}`, fontSize: 13, verticalAlign: "top" };
const num = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const Cartao = ({ titulo, apoio, children }) => (
  <section style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: 16, minWidth: 0 }}>
    <h3 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO }}>{titulo}</h3>
    {apoio && <p style={{ margin: "3px 0 0", fontSize: 12.5, color: APOIO }}>{apoio}</p>}
    <div style={{ marginTop: 12 }}>{children}</div>
  </section>
);
/* Os números do gráfico para quem não lê o desenho, ou quer copiar. */
function EmTabela({ primeira, itens, nome }) {
  const [aberta, setAberta] = useState(false);
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" aria-expanded={aberta} onClick={() => setAberta((v) => !v)}
        style={{ background: "#fff", color: AZUL_MEDIO, border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
        {aberta ? "Esconder tabela" : "Ver em tabela"}
      </button>
      {aberta && (
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{[primeira, "Pagamentos", "Entrou", "Devolvido", "Tarifas", "Ficou"].map((t, i) => <th key={t} style={i ? { ...th, textAlign: "right" } : th}>{t}</th>)}</tr></thead>
            <tbody>
              {itens.length === 0 && <tr><td style={td} colSpan={6}>Nenhum recebimento.</td></tr>}
              {itens.map((x) => (
                <tr key={x.id}>
                  <td style={td}>{nome(x)}</td><td style={{ ...td, ...num }}>{x.quantidade}</td><td style={{ ...td, ...num }}>{reais(x.entrou)}</td>
                  <td style={{ ...td, ...num }}>{x.devolvido > 0 ? reais(x.devolvido) : "—"}</td><td style={{ ...td, ...num }}>{x.tarifas > 0 ? reais(x.tarifas) : "—"}</td><td style={{ ...td, ...num }}>{reais(x.ficou)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const noDetalhe = (x) => [
  `Entrou: ${reais(x.entrou)}`, ...(x.quantidade ? [vezes(x.quantidade)] : []),
  ...(x.devolvido > 0 ? [`Devolvido: ${reais(x.devolvido)}`] : []), ...(x.tarifas > 0 ? [`Tarifas: ${reais(x.tarifas)}`] : []), ...(x.devolvido > 0 || x.tarifas > 0 ? [`Ficou: ${reais(x.ficou)}`] : []),
];

/* ================= A tela ================= */
const POR_VEZ = 15;
export function PrestacaoContas({ linhas, rec, apiUrl, token, notify, carregando, falha, tentarDeNovo, hoje }) {
  const mesHoje = hoje.slice(0, 7);
  const [mes, setMes] = useState(mesHoje);
  const [ocupado, setOcupado] = useState(null); // "pdf" | "planilha" | { feito, total }
  const [quantas, setQuantas] = useState(POR_VEZ);
  useEffect(() => setQuantas(POR_VEZ), [mes]);

  const doMes = useMemo(() => linhas.filter((l) => String(l.data).slice(0, 7) === mes), [linhas, mes]);
  const total = useMemo(() => resumir(doMes), [doMes]);
  const dias = useMemo(() => porDia(linhas, mes), [linhas, mes]);
  /* A janela de 12 meses só anda quando o mês escolhido não cabe nela: escolher um mês no gráfico não pode fazer os outros sumirem. */
  const distancia = (Number(mesHoje.slice(0, 4)) - Number(mes.slice(0, 4))) * 12 + Number(mesHoje.slice(5)) - Number(mes.slice(5));
  const fim = distancia > 11 ? mes : mesHoje;
  const meses = useMemo(() => porMes(linhas, fim), [linhas, fim]);
  const formas = useMemo(() => porForma(doMes), [doMes]);
  const maiorForma = formas[0]?.entrou || 0;
  const semData = doMes.filter((l) => l.semData).length, foraDosMeses = linhas.filter((l) => !l.data).length;
  const parcial = mes === mesHoje;
  const dia = (iso) => `${Number(iso.slice(8))}/${iso.slice(5, 7)}`;

  const fazer = async (qual, acao) => {
    if (!doMes.length) { notify(`Nenhum recebimento em ${nomeDoMes(mes)}.`); return; }
    /* Sem as tarifas o arquivo sairia com elas zeradas, e no papel ninguém saberia. */
    if (falha) { notify("As tarifas do Mercado Pago não carregaram, e o arquivo sairia com elas zeradas. Toque em \"Tentar de novo\" e gere outra vez."); return; }
    setOcupado(qual);
    try { await acao(); } catch (e) { notify(e.message || "Não foi possível gerar o arquivo agora. Tente de novo em instantes."); }
    setOcupado(null);
  };
  const pdf = () => fazer("pdf", async () => salvarArquivo(() => pdfDoMes({ apiUrl, token, mes, linhas: doMes }), `prestacao-de-contas-fn-${mes}.pdf`));
  const planilha = () => fazer("planilha", async () => Fin.baixarBlob(planilhaDeRecebimentos(doMes), nomeDaPlanilha(mes)));
  const tudo = () => fazer({ feito: 0, total: 0 }, async () => {
    const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
    const principais = [
      { caminho: `Prestação de contas ${mes}.pdf`, dados: await bytes(await pdfDoMes({ apiUrl, token, mes, linhas: doMes })) },
      { caminho: `Recebimentos ${mes}.xlsx`, dados: await bytes(planilhaDeRecebimentos(doMes)) },
    ];
    const { arquivos, falhas } = await comprovantesDoMes({ linhas: doMes, rec, apiUrl, token, aoAndar: setOcupado });
    Fin.baixarBlob(Fin.criarZip([...principais, ...arquivos.map((a) => ({ ...a, caminho: `Comprovantes/${a.caminho}` }))]), `prestacao-de-contas-fn-${mes}.zip`);
    notify(falhas ? `Arquivo gerado, mas ${falhas === 1 ? "1 comprovante não baixou" : `${falhas} comprovantes não baixaram`}. Gere de novo para tentar incluir.` : "Arquivo para o contador gerado ✓");
  });

  const quadros = [
    ["Entrou", reais(total.entrou), vezes(total.quantidade), AZUL_MARINHO],
    ["Devolvido a clientes", reais(total.devolvido), total.devolvido > 0 ? "saiu da conta no mês" : "nenhuma devolução", AZUL_MARINHO],
    ["Tarifas do Mercado Pago", reais(total.tarifas), total.tarifas > 0 ? `${porcento(total.percentual)} do que pagou tarifa` : "nenhuma tarifa", AZUL_MARINHO],
    ["Ficou para a FN", reais(total.ficou), "entrou, menos devoluções e tarifas", VERDE],
  ];
  const zipando = ocupado && typeof ocupado === "object";
  const Girando = () => <Loader2 size={14} className="spin" />;

  return (
    <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 18, color: AZUL_MARINHO }}>Prestação de contas</h2>
        <p style={{ fontSize: 13, color: APOIO, margin: "4px 0 0" }}>
          Tudo o que entrou na FN, no dia em que o dinheiro caiu: Mercado Pago, Pix em outra conta, dinheiro e outras receitas. Os gráficos, o PDF e a planilha saem da mesma lista.
        </p>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div>
          <label htmlFor="mes-prestacao" style={{ display: "block", marginBottom: 4, fontSize: 12, fontWeight: 600, color: APOIO }}>Mês</label>
          <input id="mes-prestacao" type="month" value={mes} max={mesHoje} onChange={(e) => /^\d{4}-\d{2}$/.test(e.target.value) && e.target.value <= mesHoje && setMes(e.target.value)}
            style={{ padding: "9px 11px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 14, background: "#fff", fontFamily: "inherit" }} />
        </div>
        <button className="btn-solid" style={{ width: "auto" }} onClick={pdf} disabled={!!ocupado || carregando}>{ocupado === "pdf" ? <Girando /> : <FileText size={14} />} PDF do mês</button>
        <button className="btn-solid" style={{ width: "auto" }} onClick={planilha} disabled={!!ocupado || carregando}>{ocupado === "planilha" ? <Girando /> : <FileSpreadsheet size={14} />} Planilha do mês</button>
        <button className="btn-solid" style={{ width: "auto", background: "#fff", color: AZUL_MEDIO, border: `1px solid ${AZUL_MEDIO}` }} onClick={tudo} disabled={!!ocupado || carregando}
          title="O PDF, a planilha e todos os comprovantes do mês num arquivo só">
          {zipando ? <><Girando /> {ocupado.total ? `Comprovante ${ocupado.feito + 1} de ${ocupado.total}` : "Preparando"}</> : <><Archive size={14} /> Tudo para o contador (.zip)</>}
        </button>
      </div>

      {falha && (
        <div role="alert" style={{ background: "#FFF4E0", border: "1px solid #F0D9A8", color: AMBAR, borderRadius: 10, padding: "10px 12px", fontSize: 13 }}>
          Não consegui ler as tarifas do Mercado Pago ({falha}). Os valores recebidos estão certos, mas as tarifas aparecem zeradas.{" "}
          <button type="button" onClick={tentarDeNovo} style={{ background: "none", border: "none", padding: 0, color: AZUL_MEDIO, fontWeight: 700, cursor: "pointer", fontSize: 13, textDecoration: "underline" }}>Tentar de novo</button>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
        {quadros.map(([rotulo, valor, apoio, cor]) => (
          <div key={rotulo} style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: "12px 14px", minWidth: 0 }}>
            <div style={{ fontSize: 12.5, color: APOIO }}>{rotulo}</div>
            <div style={{ fontSize: 21, fontWeight: 700, color: cor, margin: "2px 0", overflowWrap: "anywhere" }}>{carregando ? "…" : valor}</div>
            <div style={{ fontSize: 12, color: APOIO }}>{carregando ? "" : apoio}</div>
          </div>
        ))}
      </div>
      {(total.semTarifa > 0 || semData > 0 || foraDosMeses > 0) && !carregando && !falha && (
        <p style={{ fontSize: 12.5, color: APOIO, margin: 0, lineHeight: 1.6 }}>
          {total.semTarifa > 0 && <>{total.semTarifa === 1 ? "1 pagamento do Mercado Pago deste mês é" : `${total.semTarifa} pagamentos do Mercado Pago deste mês são`} de antes de o sistema guardar a tarifa: ela não está na conta. </>}
          {semData > 0 && <>{semData === 1 ? "1 baixa antiga está" : `${semData} baixas antigas estão`} sem a data do pagamento e {semData === 1 ? "aparece" : "aparecem"} no dia do serviço. </>}
          {foraDosMeses > 0 && <>{foraDosMeses === 1 ? "1 recebimento antigo não tem data nenhuma e não entra" : `${foraDosMeses} recebimentos antigos não têm data nenhuma e não entram`} em mês nenhum.</>}
        </p>
      )}

      <Cartao titulo={`Recebido por dia em ${nomeDoMes(mes)}`} apoio={parcial ? "O mês ainda não terminou." : undefined}>
        <Colunas itens={dias} valorDe={(d) => d.entrou} descricao={`Recebido por dia em ${nomeDoMes(mes)}: ${reais(total.entrou)} em ${vezes(total.quantidade)}`}
          noRodape={(d, i) => (i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : "")} detalhe={(d) => ({ titulo: `Dia ${dia(d.id)}`, linhas: noDetalhe(d) })} />
        <EmTabela primeira="Dia" itens={dias.filter((d) => d.quantidade || d.devolvido)} nome={(d) => Fin.dataBr(d.id)} />
      </Cartao>

      <Cartao titulo="Recebido por mês" apoio={`Os 12 meses até ${nomeDoMes(fim)}. Escolha um mês no gráfico para ver os números dele.`}>
        <Colunas itens={meses} valorDe={(m) => m.entrou} marcado={mes} aoEscolher={setMes} descricao="Recebido por mês nos últimos 12 meses"
          noRodape={(m, i, faixa) => (faixa < 26 && i % 2 !== (meses.length - 1) % 2 ? "" : mesCurto(m.id))} detalhe={(m) => ({ titulo: maiuscula(nomeDoMes(m.id)), linhas: noDetalhe(m) })} />
        <EmTabela primeira="Mês" itens={meses} nome={(m) => maiuscula(nomeDoMes(m.id))} />
      </Cartao>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16 }}>
        <Cartao titulo="Como os clientes pagaram" apoio={maiuscula(nomeDoMes(mes))}>
          {formas.length === 0 && <p style={{ margin: 0, fontSize: 13, color: APOIO }}>Nenhum recebimento neste mês.</p>}
          <div style={{ display: "grid", gap: 14 }}>
            {formas.map((f) => (
              <div key={f.id}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                  <span style={{ minWidth: 0 }}>{f.id}</span><strong style={{ whiteSpace: "nowrap", color: AZUL_MARINHO }}>{reais(f.entrou)}</strong>
                </div>
                <div style={{ height: 10, margin: "4px 0 3px" }}><div style={{ width: `${Math.max(1, f.entrou / maiorForma * 100)}%`, height: 10, background: AZUL_MEDIO, borderRadius: "0 4px 4px 0" }} /></div>
                <div style={{ fontSize: 12, color: APOIO }}>
                  {vezes(f.quantidade)} · {porcento(total.entrou > 0 ? f.entrou / total.entrou * 100 : 0)} do que entrou{f.tarifas > 0 ? ` · tarifa ${reais(f.tarifas)} (${porcento(f.percentual)})` : ""}
                </div>
              </div>
            ))}
          </div>
        </Cartao>
        <Cartao titulo="Tarifas do Mercado Pago por mês" apoio="O que o Mercado Pago descontou de verdade em cada pagamento.">
          <Colunas itens={meses} valorDe={(m) => m.tarifas} marcado={mes} aoEscolher={setMes} altura={200} descricao="Tarifas do Mercado Pago por mês nos últimos 12 meses"
            noRodape={(m, i, faixa) => (faixa < 26 && i % 2 !== (meses.length - 1) % 2 ? "" : mesCurto(m.id))}
            detalhe={(m) => ({ titulo: maiuscula(nomeDoMes(m.id)), linhas: [`Tarifas: ${reais(m.tarifas)}`, ...(m.percentual > 0 ? [`${porcento(m.percentual)} do que pagou tarifa`] : []), ...(m.semTarifa > 0 ? [`${vezes(m.semTarifa)} sem a tarifa anotada`] : [])] })} />
        </Cartao>
      </div>

      <Cartao titulo={`Os pagamentos de ${nomeDoMes(mes)}, um por um`} apoio="O comprovante em PDF sai para tudo o que entrou pelo Mercado Pago.">
        {doMes.length === 0 ? <p style={{ margin: 0, fontSize: 13, color: APOIO }}>Nenhum recebimento neste mês.</p> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Data", "Cliente", "Como pagou", "Valor", "Tarifa", "Ficou", "Comprovante"].map((t, i) => <th key={t} style={i > 2 && i < 6 ? { ...th, textAlign: "right" } : th}>{t}</th>)}</tr></thead>
              <tbody>
                {doMes.slice(0, quantas).map((l, i) => (
                  <tr key={`${l.id || ""}-${i}`}>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{Fin.dataBr(l.data)}{l.semData && <div style={{ fontSize: 11.5, color: APOIO }}>dia do serviço</div>}</td>
                    <td style={td}><strong>{l.cliente || "—"}</strong><div style={{ fontSize: 11.5, color: APOIO }}>{[l.servico, l.empreendimento].filter(Boolean).join(" · ")}</div></td>
                    <td style={td}>{l.valor < 0 ? <>Devolução<div style={{ fontSize: 11.5, color: APOIO }}>{l.formaCompleta}</div></> : l.formaCompleta}</td>
                    <td style={{ ...td, ...num, color: l.valor < 0 ? AMBAR : undefined, fontWeight: 600 }}>{reais(l.valor)}</td>
                    <td style={{ ...td, ...num }}>{l.taxa > 0 ? reais(l.taxa) : l.semTarifa ? "não informada" : "—"}</td>
                    <td style={{ ...td, ...num }}>{reais(l.liquido)}</td>
                    <td style={td}>
                      {l.ids && l.valor > 0 ? <BotaoComprovante apiUrl={apiUrl} token={token} notify={notify} numero={l.ids} nome={l.cliente} pagoEm={l.data} valor={l.valor} />
                        : <span style={{ fontSize: 12.5, color: APOIO }}>{/^Sim/.test(l.comprovante) ? "anexado pela equipe" : "—"}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {doMes.length > quantas && (
          <button type="button" className="btn-mini" style={{ marginTop: 10, background: "#fff", color: AZUL_MEDIO, border: `1px solid ${AZUL_MEDIO}` }} onClick={() => setQuantas(doMes.length)}>Mostrar todos os {doMes.length}</button>
        )}
      </Cartao>
    </div>
  );
}
