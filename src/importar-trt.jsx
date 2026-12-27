/* ============================================================
   IMPORTAR BASE › PDFs DE TRT
   ============================================================
   Pedido da Gerência (19/12/2026): um espaço onde ela solta os PDFs dos TRTs e o sistema distribui
   cada um. Quem lê o PDF e decide para onde vai é o servidor (src/importar-trt.js, trt-pdf.js e
   trt-destino.js no backend); aqui a pessoa solta os arquivos, confere a prévia, responde o que só
   ela sabe e manda gravar.

   Nada é gravado antes do botão "Importar". Os arquivos ficam na memória do navegador e vão de novo
   na hora de gravar: o servidor relê o PDF, em vez de confiar no que a tela guardou. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload, FileText, Check, AlertTriangle, HelpCircle, Building2, Loader2, Undo2, RefreshCcw, ChevronDown, ChevronRight, History, X,
} from "lucide-react";

const AZUL_MEDIO = "#2C75B5";
const AZUL_MARINHO = "#12335B";
const CINZA_CLARO = "#F1F4F8";
const CINZA_BORDA = "#D8DEE7";
const VERDE = "#1B7F4B";
const VERMELHO = "#C62828";
const AMBAR = "#B26A00";

const texto = { fontSize: 13.5, color: "#65758b", margin: "0 0 12px", lineHeight: 1.5 };
const inp = { padding: "8px 10px", border: `1px solid ${CINZA_BORDA}`, borderRadius: 8, fontSize: 13, background: "#fff", fontFamily: "inherit", width: "100%", boxSizing: "border-box", minWidth: 0 };
const btn = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "10px 18px", borderRadius: 9, border: "none", background: AZUL_MEDIO, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer" };
const btnLeve = { ...btn, padding: "7px 12px", fontSize: 13, fontWeight: 600, background: "#fff", color: AZUL_MARINHO, border: `1px solid ${CINZA_BORDA}` };
const escolhido = { background: "#EAF2FB", border: `1.5px solid ${AZUL_MEDIO}` };

const dataBr = (v) => (v ? String(v).slice(0, 10).split("-").reverse().join("/") : "—");
const real = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const DESTINO = {
  reforma: { rotulo: "Reforma", vaiPara: "Documentação ART/TRT" },
  "vistoria-individual": { rotulo: "Vistoria individual", vaiPara: "ART de vistoria individual" },
  "vistoria-multipla": { rotulo: "Vistoria múltipla", vaiPara: "ART de vistoria coletiva" },
};
const ACAO = {
  ligar: ["Já está no sistema", AZUL_MARINHO, "#EAF2FB"], mesmo: ["Mesmo cliente de outro TRT daqui", AZUL_MARINHO, "#EAF2FB"], criar: ["Cliente novo, base antiga", VERDE, "#E6F4EC"],
  fila: ["Cliente novo, Fila de espera", "#6E36BE", "#F1EAFB"], fora: ["Fica de fora", "#5a6a80", CINZA_CLARO], decidir: ["Falta a sua resposta", "#8a5300", "#FFF4E0"],
};

/* "novo:" é o cadastro que esta mesma importação vai criar, com um TRT de data anterior. */
const acaoDe = (pessoa) => (pessoa.acao === "ligar" && pessoa.cadastro?.id.startsWith("novo:") ? "mesmo" : pessoa.acao);

/* ---------------- Arquivos ---------------- */

/* Os limites do servidor: 8 PDFs e 10 MB por requisição. Em base64 o arquivo cresce um terço. */
const ARQUIVOS_POR_VEZ = 8;
const BYTES_POR_VEZ = 6 * 1024 * 1024;
const PDF_MAX = BYTES_POR_VEZ;

function emGrupos(arquivos) {
  const grupos = [];
  let bytes = 0;
  for (const a of arquivos) {
    if (!grupos.length || grupos[grupos.length - 1].length >= ARQUIVOS_POR_VEZ || bytes + a.bytes.length > BYTES_POR_VEZ) { grupos.push([]); bytes = 0; }
    grupos[grupos.length - 1].push(a);
    bytes += a.bytes.length;
  }
  return grupos;
}

const emBase64 = (bytes) => new Promise((resolver, rejeitar) => {
  const leitor = new FileReader();
  leitor.onload = () => resolver(String(leitor.result).split(",")[1] || "");
  leitor.onerror = () => rejeitar(new Error("Não foi possível ler o arquivo."));
  leitor.readAsDataURL(new Blob([bytes]));
});
const paraEnviar = (arquivos) => Promise.all(arquivos.map(async (a) => ({ nome: a.nome, base64: await emBase64(a.bytes) })));

const ehPdf = (nome) => /\.pdf$/i.test(nome);
const ehZip = (nome) => /\.zip$/i.test(nome);
const soNome = (caminho) => caminho.split(/[\\/]/).pop();

/* PDFs de dentro de um .zip, sem biblioteca: o índice fica no fim do arquivo, e o navegador já sabe
   descompactar. (Mesma ideia do leitor de .xlsx em fn-home-importar-planilha.jsx, só que em bytes.) */
async function pdfsDoZip(arquivo) {
  const buffer = await arquivo.arrayBuffer();
  const dv = new DataView(buffer);
  let fim = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error(`"${arquivo.name}" não parece um .zip válido.`);
  const pdfs = [];
  let p = dv.getUint32(fim + 16, true);
  for (let k = 0; k < dv.getUint16(fim + 10, true); k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true);
    const tamanho = dv.getUint32(p + 20, true);
    const n = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comentario = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = soNome(new TextDecoder().decode(new Uint8Array(buffer, p + 46, n)));
    p += 46 + n + extra + comentario;
    /* "._arquivo.pdf" é lixo que o Mac põe no zip. */
    if (!ehPdf(nome) || nome.startsWith("._")) continue;
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const bytes = new Uint8Array(buffer, inicio, tamanho);
    if (metodo === 0) { pdfs.push({ nome, bytes }); continue; }
    if (metodo !== 8 || typeof DecompressionStream === "undefined") throw new Error(`Não consegui abrir "${arquivo.name}" neste navegador. Extraia o zip e solte os PDFs.`);
    const aberto = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")));
    pdfs.push({ nome, bytes: new Uint8Array(await aberto.arrayBuffer()) });
  }
  return pdfs;
}

/* Pasta arrastada: o navegador entrega a pasta, não os arquivos, e em blocos de até 100. */
async function arquivosDaEntrada(entrada) {
  if (entrada.isFile) return [await new Promise((ok, erro) => entrada.file(ok, erro))];
  const leitor = entrada.createReader();
  const dentro = [];
  for (;;) {
    const bloco = await new Promise((ok, erro) => leitor.readEntries(ok, erro));
    if (!bloco.length) break;
    dentro.push(...bloco);
  }
  return (await Promise.all(dentro.map(arquivosDaEntrada))).flat();
}

async function abrirSoltos(lista) {
  const pdfs = [], recusados = [];
  for (const arquivo of lista) {
    try {
      if (ehZip(arquivo.name)) {
        const dentro = await pdfsDoZip(arquivo);
        if (dentro.length) pdfs.push(...dentro); else recusados.push({ nome: arquivo.name, falha: "Este zip não tem nenhum PDF." });
      } else if (ehPdf(arquivo.name)) pdfs.push({ nome: arquivo.name, bytes: new Uint8Array(await arquivo.arrayBuffer()) });
      else recusados.push({ nome: arquivo.name, falha: "Não é PDF nem ZIP." });
    } catch (e) {
      recusados.push({ nome: arquivo.name, falha: e.message || "Não foi possível abrir." });
    }
  }
  const grandes = pdfs.filter((p) => p.bytes.length > PDF_MAX);
  return { pdfs: pdfs.filter((p) => p.bytes.length <= PDF_MAX), recusados: [...recusados, ...grandes.map((p) => ({ nome: p.nome, falha: "Grande demais para ser um TRT." }))] };
}

const novoLote = () => crypto.randomUUID?.() || "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

/* ---------------- Peças ---------------- */

function Caixa({ icon: Icon, titulo, cor = AZUL_MEDIO, children }) {
  return (
    <section style={{ background: "#fff", border: `1px solid ${CINZA_BORDA}`, borderRadius: 14, padding: 18, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: CINZA_CLARO, display: "grid", placeItems: "center", flexShrink: 0 }}><Icon size={16} color={cor} /></div>
        <h3 style={{ margin: 0, fontSize: 15, color: AZUL_MARINHO }}>{titulo}</h3>
      </div>
      {children}
    </section>
  );
}
function Pilula({ acao }) {
  const [rotulo, cor, fundo] = ACAO[acao];
  return <span style={{ background: fundo, color: cor, borderRadius: 20, padding: "2px 9px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" }}>{rotulo}</span>;
}
function Numero({ valor, rotulo, detalhe, cor = AZUL_MARINHO }) {
  return (
    <div style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: "12px 14px" }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: cor }}>{valor}</div>
      <div style={{ fontSize: 12.5, color: "#4a5a70", fontWeight: 600 }}>{rotulo}</div>
      {detalhe && <div style={{ fontSize: 12, color: "#8593a8", marginTop: 2 }}>{detalhe}</div>}
    </div>
  );
}
function Barra({ feitos, total, rotulo }) {
  return (
    <div role="status">
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: AZUL_MARINHO, marginBottom: 8 }}>
        <Loader2 size={16} className="spin" /> {rotulo} {feitos} de {total}
      </div>
      <div style={{ height: 10, borderRadius: 6, background: CINZA_CLARO, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${total ? (feitos / total) * 100 : 0}%`, background: AZUL_MEDIO, transition: "width .3s" }} />
      </div>
    </div>
  );
}

function AreaDeSoltar({ aoSoltar, pequena }) {
  const [sobre, setSobre] = useState(false);
  const campo = useRef(null);
  const soltar = async (e) => {
    e.preventDefault();
    setSobre(false);
    /* As entradas precisam ser pegas antes do primeiro await: depois dele o navegador as esvazia. */
    const entradas = [...(e.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    const soltos = [...e.dataTransfer.files];
    aoSoltar(entradas.length ? (await Promise.all(entradas.map(arquivosDaEntrada))).flat() : soltos);
  };
  return (
    <div onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)} onDrop={soltar}
      style={{ border: `2px dashed ${sobre ? AZUL_MEDIO : "#B8C4D4"}`, background: sobre ? "#EAF2FB" : "#FAFBFD", borderRadius: 14, padding: pequena ? 18 : "38px 18px", textAlign: "center" }}>
      {!pequena && <Upload size={34} color={AZUL_MEDIO} style={{ marginBottom: 8 }} />}
      <div style={{ fontSize: pequena ? 13.5 : 16, fontWeight: 700, color: AZUL_MARINHO, marginBottom: 4 }}>
        {pequena ? "Faltou algum? Solte mais PDFs aqui" : "Solte aqui os PDFs dos TRTs"}
      </div>
      {!pequena && <div style={{ fontSize: 13, color: "#65758b", marginBottom: 14 }}>Pode soltar todos de uma vez, a pasta inteira ou o arquivo ZIP.</div>}
      <button type="button" style={pequena ? { ...btnLeve, marginTop: 8 } : btn} onClick={() => campo.current?.click()}><FileText size={15} /> Escolher arquivos</button>
      <input ref={campo} type="file" multiple accept=".pdf,.zip,application/pdf" aria-label="Escolher PDFs dos TRTs" style={{ display: "none" }}
        onChange={(e) => { const lista = [...e.target.files]; e.target.value = ""; if (lista.length) aoSoltar(lista); }} />
    </div>
  );
}

/* O que fazer com uma pessoa do TRT. Vazio = o que o sistema decidiu. */
function EscolhaDaPessoa({ pessoa, reforma, valor, aoMudar }) {
  return (
    <select style={{ ...inp, padding: "6px 8px", fontSize: 12.5 }} value={valor || ""} onChange={(e) => aoMudar(e.target.value)} aria-label={`O que fazer com ${pessoa.nome}`}>
      <option value="">{pessoa.acao === "decidir" && !valor ? "Escolha…" : "Como o sistema decidiu"}</option>
      {pessoa.alternativas.map((a) => (
        <option key={a.id} value={a.id}>É este cadastro: {[a.nome, a.unidade, a.empreendimento, a.data && dataBr(a.data)].filter(Boolean).join(" · ")}</option>
      ))}
      <option value="criar">{reforma ? "Criar cadastro novo" : "Já foi vistoriada: criar na base antiga"}</option>
      {!reforma && <option value="fila">Ainda vai ser vistoriada: Fila de espera</option>}
      <option value="fora">Deixar de fora</option>
    </select>
  );
}

const RESPOSTAS = [["criar", "Já foram vistoriadas", "Já foi vistoriada"], ["fila", "Ainda vão ser: Fila de espera", "Ainda vai ser: Fila de espera"], ["fora", "Deixar de fora", "Deixar de fora"]];

/* TRT de vistoria ainda no prazo, com gente que não está no sistema. */
function Pergunta({ plano, escolhas, responder, escolherPessoa }) {
  const [aberto, setAberto] = useState(false);
  const semCadastro = plano.pessoas.filter((p) => p.noPrazo);
  /* Quem já foi respondido na lista continua nela, para dar para voltar atrás. */
  const duvidas = plano.pessoas.filter((p) => !p.noPrazo && (p.acao === "decidir" || escolhas.pessoas[p.chave]));
  const listar = aberto ? plano.pessoas.filter((p) => p.noPrazo || duvidas.includes(p)) : duvidas;
  const resposta = escolhas.novos[plano.numero];
  return (
    <div style={{ border: `1px solid ${CINZA_BORDA}`, borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 13.5, color: AZUL_MARINHO, fontWeight: 700 }}>
        {plano.empreendimento || plano.pessoas[0].endereco || "Sem endereço"}
        <span style={{ fontWeight: 400, color: "#65758b" }}> · {plano.numero} · de {dataBr(plano.emitidaEm)}{plano.destino !== "reforma" && `, vale até ${dataBr(plano.validaAte)}`}</span>
      </div>
      {semCadastro.length > 0 && (
        <>
          <div style={{ fontSize: 13, color: "#4a5a70", margin: "6px 0 10px" }}>
            {semCadastro.length === 1 ? <><strong>{semCadastro[0].nome}</strong> não está no sistema.</> : <><strong>{semCadastro.length} pessoas</strong> deste TRT não estão no sistema.</>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {RESPOSTAS.map(([chave, varias, uma]) => (
              <button key={chave} type="button" aria-pressed={resposta === chave} style={{ ...btnLeve, ...(resposta === chave ? escolhido : {}) }} onClick={() => responder([plano], chave)}>
                {resposta === chave && <Check size={14} />} {semCadastro.length === 1 ? uma : varias}
              </button>
            ))}
          </div>
          {semCadastro.length > 1 && (
            <button type="button" onClick={() => setAberto(!aberto)} style={{ background: "none", border: "none", color: AZUL_MEDIO, fontSize: 12.5, fontWeight: 600, cursor: "pointer", padding: "10px 0 0", display: "inline-flex", alignItems: "center", gap: 4 }}>
              {aberto ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Responder uma por uma
            </button>
          )}
        </>
      )}
      {listar.map((p) => (
        <div key={p.chave} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8, alignItems: "center", borderTop: `1px solid ${CINZA_CLARO}`, padding: "8px 0 0", marginTop: 8 }}>
          <div style={{ fontSize: 13 }}>
            <strong>{p.nome}</strong> <span style={{ color: "#65758b" }}>{p.unidade}</span>
            {p.acao === "decidir" && !p.noPrazo && <div style={{ fontSize: 12.5, color: "#8a5300" }}>{p.motivo}</div>}
          </div>
          <EscolhaDaPessoa pessoa={p} reforma={plano.destino === "reforma"} valor={escolhas.pessoas[p.chave]} aoMudar={(v) => escolherPessoa(p.chave, v)} />
        </div>
      ))}
    </div>
  );
}

const SITUACAO = { pronto: ["Pronto", VERDE], decidir: ["Falta responder", AMBAR], fora: ["Fica de fora", "#5a6a80"], "ja-importado": ["Já está no sistema", "#5a6a80"] };
const temAviso = (p) => p.avisos.length > 0 || p.pessoas.some((x) => x.avisos.length > 0);
const FILTROS = [["todos", "Todos", () => true], ["aviso", "Com aviso", temAviso], ["reforma", "Reforma", (p) => p.destino === "reforma"],
  ["vistoria-individual", "Vistoria individual", (p) => p.destino === "vistoria-individual"], ["vistoria-multipla", "Vistoria múltipla", (p) => p.destino === "vistoria-multipla"],
  ["fora", "Não entram", (p) => ["fora", "ja-importado"].includes(p.situacao)]];
const POR_PAGINA = 40;
const paraBusca = (v) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* Em colunas que se empilham, e não numa tabela: com o menu aberto ou no celular, a tabela rolava
   de lado e escondia o botão Mudar. */
const emColunas = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: "6px 14px", alignItems: "start", fontSize: 13 };
const miudo = { fontSize: 12.5, color: "#65758b" };

function LinhaDoTrt({ plano, escolhas, escolherPessoa }) {
  const [aberta, setAberta] = useState(false);
  const { rotulo, vaiPara } = DESTINO[plano.destino];
  const [situacao, cor] = SITUACAO[plano.situacao];
  const avisos = [...plano.avisos, ...plano.pessoas.flatMap((p) => p.avisos.map((a) => (plano.pessoas.length > 1 ? `${p.nome}: ${a}` : a)))];
  const conta = new Map();
  if (["pronto", "decidir"].includes(plano.situacao)) plano.pessoas.forEach((p) => conta.set(acaoDe(p), (conta.get(acaoDe(p)) || 0) + 1));
  const uma = plano.pessoas.length === 1 ? plano.pessoas[0] : null;
  const ondeFica = uma ? [uma.empreendimento || uma.endereco, uma.unidade].filter(Boolean).join(" · ") : plano.empreendimento || plano.onde;
  return (
    <div style={{ borderBottom: `1px solid ${CINZA_CLARO}`, padding: "11px 0" }}>
      <div style={emColunas}>
        <div style={{ minWidth: 0 }}>
          <strong>{uma ? uma.nome : plano.pessoas.length ? `${plano.pessoas.length} pessoas` : plano.numero}</strong>
          {ondeFica && <div style={miudo}>{ondeFica}</div>}
          <div style={{ ...miudo, color: "#8593a8" }}>{[plano.pessoas.length && plano.numero, dataBr(plano.emitidaEm), rotulo].filter(Boolean).join(" · ")}</div>
        </div>
        <div>
          <div style={{ fontWeight: 700, color: cor }}>{plano.situacao === "pronto" ? vaiPara : situacao}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
            {[...conta].map(([acao, n]) => <span key={acao} style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 12.5 }}>{n > 1 && n}<Pilula acao={acao} /></span>)}
            {plano.pessoas.length > 0 && plano.situacao !== "ja-importado" && <button type="button" style={{ ...btnLeve, padding: "3px 9px", fontSize: 12 }} aria-expanded={aberta} onClick={() => setAberta(!aberta)}>{aberta ? "Fechar" : "Mudar"}</button>}
          </div>
        </div>
        <div style={miudo}>
          {plano.motivo || uma?.motivo}
          {avisos.slice(0, aberta ? undefined : 2).map((a, i) => <div key={i} style={{ color: "#8a5300" }}>{a}</div>)}
          {!aberta && avisos.length > 2 && <div style={{ color: "#8a5300" }}>e mais {plural(avisos.length - 2, "aviso", "avisos")}</div>}
        </div>
      </div>
      {aberta && (
        <div style={{ background: "#FAFBFD", borderRadius: 10, padding: "4px 12px", marginTop: 10 }}>
          {plano.pessoas.map((p) => (
            <div key={p.chave} style={{ ...emColunas, padding: "9px 0" }}>
              {!uma && <div><strong>{p.nome}</strong><div style={miudo}>{[p.empreendimento || p.endereco, p.unidade].filter(Boolean).join(" · ")}</div></div>}
              {(!uma || p.cadastro) && (
                <div>
                  {!uma && <Pilula acao={acaoDe(p)} />}
                  {p.cadastro && <div style={{ ...miudo, marginTop: 3 }}>Cadastro: {[p.cadastro.nome, p.cadastro.unidade, p.cadastro.status].filter(Boolean).join(" · ")}</div>}
                </div>
              )}
              <div>
                <EscolhaDaPessoa pessoa={p} reforma={plano.destino === "reforma"} valor={escolhas.pessoas[p.chave]} aoMudar={(v) => escolherPessoa(p.chave, v)} />
                {!uma && p.motivo && <div style={{ ...miudo, marginTop: 4 }}>{p.motivo}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TabelaDosTrts({ planos, escolhas, escolherPessoa }) {
  const [filtro, setFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const [ate, setAte] = useState(POR_PAGINA);
  const termo = paraBusca(busca.trim());
  const visiveis = planos.filter(FILTROS.find(([chave]) => chave === filtro)[2])
    .filter((p) => !termo || paraBusca(`${p.numero} ${p.empreendimento || ""} ${p.onde || ""} ${p.pessoas.map((x) => `${x.nome} ${x.unidade} ${x.empreendimento || x.endereco}`).join(" ")}`).includes(termo));
  return (
    <Caixa icon={FileText} titulo={`Conferir TRT por TRT (${planos.length})`}>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 10 }}>
        {FILTROS.map(([chave, rotulo, serve]) => {
          const n = planos.filter(serve).length;
          return n > 0 && (
            <button key={chave} type="button" aria-pressed={filtro === chave} style={{ ...btnLeve, padding: "5px 11px", fontSize: 12.5, borderRadius: 20, ...(filtro === chave ? escolhido : {}) }}
              onClick={() => { setFiltro(chave); setAte(POR_PAGINA); }}>{rotulo} ({n})</button>
          );
        })}
        <input style={{ ...inp, width: 230, padding: "6px 10px" }} placeholder="Buscar nome, TRT ou prédio" value={busca} onChange={(e) => { setBusca(e.target.value); setAte(POR_PAGINA); }} />
      </div>
      {visiveis.slice(0, ate).map((p) => <LinhaDoTrt key={p.numero} plano={p} escolhas={escolhas} escolherPessoa={escolherPessoa} />)}
      {!visiveis.length && <p style={{ ...texto, margin: "12px 0 0" }}>Nenhum TRT com esse filtro.</p>}
      {visiveis.length > ate && <button type="button" style={{ ...btnLeve, marginTop: 12 }} onClick={() => setAte(ate + POR_PAGINA * 2)}>Mostrar mais ({visiveis.length - ate})</button>}
    </Caixa>
  );
}

/* Uma linha por motivo, e não por arquivo: quando a conexão cai, são dezenas com a mesma frase. */
function ListaDeFalhas({ itens }) {
  const porMotivo = new Map();
  for (const f of itens) {
    const motivo = f.falha || f.mensagem;
    porMotivo.set(motivo, [...(porMotivo.get(motivo) || []), f.numero || f.nome]);
  }
  return (
    <div style={{ display: "grid", gap: 6, fontSize: 12.5, color: "#4a5a70", overflowWrap: "anywhere" }}>
      {[...porMotivo].map(([motivo, quais]) => (
        <div key={motivo}>
          <div><strong>{motivo}</strong></div>
          {quais.length <= 6 ? quais.join(", ") : <details><summary style={{ cursor: "pointer" }}>Ver os {quais.length}</summary>{quais.join(", ")}</details>}
        </div>
      ))}
    </div>
  );
}

/* ---------------- A tela ---------------- */

const SEM_ESCOLHAS = { pessoas: {}, novos: {}, empreendimentos: {} };

export default function ImportarTrts({ token, apiFetch, notify, empreendimentosRef = [], aoMudarBase }) {
  const [fase, setFase] = useState("vazio"); // vazio | lendo | conferir | importando | pronto
  const [progresso, setProgresso] = useState({ feitos: 0, total: 0 });
  const [lidos, setLidos] = useState([]); // [{ nome, bytes, trt }], um por número de TRT
  const [falhas, setFalhas] = useState([]);
  const [escolhas, setEscolhas] = useState(SEM_ESCOLHAS);
  const [opcoes, setOpcoes] = useState({ pagos: true, taxas: true });
  const [previa, setPrevia] = useState(null);
  const [planejando, setPlanejando] = useState(false);
  const [perguntados, setPerguntados] = useState([]); // TRTs que pediram resposta: ficam na tela depois de respondidos
  const [resultados, setResultados] = useState([]);
  const [lotes, setLotes] = useState([]);
  const [desfazendo, setDesfazendo] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const pedido = useRef(0);
  const naPrevia = useRef(SEM_ESCOLHAS); // as respostas com que a prévia da tela foi feita
  const lote = useRef(null);

  const post = (rota, body) => apiFetch(`/api/importar-trts${rota}`, { method: "POST", token, body });
  const carregarLotes = () => apiFetch("/api/importar-trts", { token }).then((r) => setLotes(r.lotes || [])).catch(() => {});
  useEffect(() => { carregarLotes(); }, []);

  /* Fechar a aba no meio interrompe: o que já entrou fica, e o resto não. Melhor avisar. */
  useEffect(() => {
    if (fase !== "importando") return undefined;
    const segurar = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [fase]);

  const oficiais = useMemo(() => [...new Set(empreendimentosRef.map((e) => e.empreendimento).filter(Boolean))].sort(), [empreendimentosRef]);

  async function soltar(lista) {
    setFase("lendo");
    setConfirmando(false);
    setProgresso({ feitos: 0, total: 0 });
    const { pdfs, recusados } = await abrirSoltos(lista);
    setProgresso({ feitos: 0, total: pdfs.length });
    const novos = [], ruins = [...recusados];
    const fila = emGrupos(pdfs);
    const ler = async () => {
      for (let grupo = fila.shift(); grupo; grupo = fila.shift()) {
        try {
          const envio = { arquivos: await paraEnviar(grupo) };
          /* Ler não grava nada: se a conexão falhou, dá para insistir uma vez sem medo. */
          const { arquivos } = await post("/ler", envio).catch((e) => { if (e.status) throw e; return post("/ler", envio); });
          arquivos.forEach((a, i) => (a.trt ? novos.push({ ...grupo[i], trt: a.trt }) : ruins.push({ nome: a.nome, falha: a.falha })));
        } catch (e) {
          ruins.push(...grupo.map((g) => ({ nome: g.nome, falha: e.message })));
        }
        setProgresso((p) => ({ ...p, feitos: p.feitos + grupo.length }));
      }
    };
    await Promise.all([ler(), ler()]);

    /* O mesmo TRT em dois arquivos (baixado duas vezes, ou solto de novo) conta uma vez. */
    const juntos = new Map([...lidos, ...novos].map((l) => [l.trt.numero, l]));
    const repetidos = lidos.length + novos.length - juntos.size;
    if (repetidos) notify(`${plural(repetidos, "arquivo repetido foi ignorado", "arquivos repetidos foram ignorados")}.`);
    const todos = [...juntos.values()];
    setLidos(todos);
    /* Arquivo que falhou antes e foi solto de novo vale pelo resultado de agora. */
    const soltosAgora = new Set(pdfs.map((p) => p.nome));
    setFalhas((antes) => (lidos.length ? [...antes.filter((f) => !soltosAgora.has(f.nome)), ...ruins] : ruins));
    if (!todos.length) { setFase("vazio"); return; }
    await planejar(todos, escolhas, true);
    setFase("conferir");
  }

  /* A prévia vem do servidor, refeita a cada resposta. Só vale a do último pedido. */
  async function planejar(arquivos, novasEscolhas, primeira = false) {
    const vez = ++pedido.current;
    const trts = arquivos.map(({ trt }) => ({ ...trt, observacoes: "", atividades: [] }));
    setEscolhas(novasEscolhas);
    setPlanejando(true);
    try {
      let usadas = novasEscolhas;
      let r = await post("/plano", { trts, escolhas: usadas });
      /* Nome do prédio que outro TRT do mesmo endereço já disse: entra preenchido, e dá para mudar. */
      const sugeridos = primeira ? r.resumo.semEmpreendimento.filter((e) => e.sugestao && usadas.empreendimentos[e.chave] === undefined) : [];
      if (sugeridos.length) {
        usadas = { ...usadas, empreendimentos: { ...usadas.empreendimentos, ...Object.fromEntries(sugeridos.map((e) => [e.chave, e.sugestao])) } };
        r = await post("/plano", { trts, escolhas: usadas });
      }
      if (vez !== pedido.current) return;
      naPrevia.current = usadas;
      setEscolhas(usadas);
      setPrevia(r);
      setPerguntados((ja) => [...new Set([...ja, ...r.planos.filter((p) => p.situacao === "decidir").map((p) => p.numero)])]);
    } catch (e) {
      if (vez !== pedido.current) return;
      /* A tela continua na última prévia que chegou, então a resposta que não entrou nela volta atrás. */
      setEscolhas(naPrevia.current);
      notify(`Não foi possível montar a prévia: ${e.message}`);
    } finally {
      if (vez === pedido.current) setPlanejando(false);
    }
  }
  const mudar = (mudanca) => planejar(lidos, { ...escolhas, ...mudanca });
  /* A resposta para o TRT inteiro vale por cima do que tinha sido respondido pessoa por pessoa. */
  const responder = (planos, acao) => {
    const perguntadas = new Set(planos.flatMap((p) => p.pessoas.filter((x) => x.noPrazo).map((x) => x.chave)));
    mudar({
      pessoas: Object.fromEntries(Object.entries(escolhas.pessoas).filter(([chave]) => !perguntadas.has(chave))),
      novos: { ...escolhas.novos, ...Object.fromEntries(planos.map((p) => [p.numero, acao])) },
    });
  };
  const escolherPessoa = (chave, acao) => {
    const pessoas = { ...escolhas.pessoas };
    if (acao) pessoas[chave] = acao; else delete pessoas[chave];
    mudar({ pessoas });
  };

  async function importar(arquivos) {
    setConfirmando(false);
    setFase("importando");
    setProgresso({ feitos: 0, total: arquivos.length });
    lote.current ||= novoLote();
    const saidas = [];
    let falhasSeguidas = 0;
    for (const grupo of emGrupos(arquivos)) {
      const todosComErro = (mensagem) => saidas.push(...grupo.map((g) => ({ nome: g.nome, numero: g.trt.numero, situacao: "erro", mensagem })));
      /* Sistema fora do ar: cada grupo esperaria um minuto para falhar igual. */
      if (falhasSeguidas >= 2) { todosComErro("Não foram enviados: a conexão caiu antes."); continue; }
      try {
        const r = await post("/distribuir", { arquivos: await paraEnviar(grupo), escolhas, opcoes, lote: lote.current });
        saidas.push(...r.resultados);
        falhasSeguidas = 0;
      } catch (e) {
        falhasSeguidas++;
        todosComErro(e.message);
      }
      setProgresso((p) => ({ ...p, feitos: p.feitos + grupo.length }));
    }
    /* Na segunda tentativa, o que deu certo agora substitui o erro de antes. */
    setResultados((antes) => [...new Map([...antes, ...saidas].map((s) => [s.numero || s.nome, s])).values()]);
    setFase("pronto");
    carregarLotes();
    aoMudarBase?.();
  }

  async function desfazer(id) {
    setDesfazendo(true);
    try {
      const r = await post("/desfazer", { lote: id });
      notify(`Importação desfeita: saíram ${plural(r.cadastros, "cadastro", "cadastros")} e ${plural(r.taxas, "taxa", "taxas")}.${r.mantidos ? ` ${plural(r.mantidos, "cadastro ficou, porque já estava em uso", "cadastros ficaram, porque já estavam em uso")}.` : ""}`);
      recomecar();
      aoMudarBase?.();
    } catch (e) {
      notify(`Não foi possível desfazer: ${e.message}`);
    } finally {
      setDesfazendo(false);
      carregarLotes();
    }
  }
  function recomecar() {
    pedido.current++;
    naPrevia.current = SEM_ESCOLHAS;
    lote.current = null;
    setFase("vazio"); setLidos([]); setFalhas([]); setPrevia(null); setEscolhas(SEM_ESCOLHAS); setPerguntados([]); setResultados([]); setConfirmando(false);
  }

  /* ---- o que aparece ---- */
  const resumo = previa?.resumo;
  const porNumero = useMemo(() => new Map(lidos.map((l) => [l.trt.numero, l])), [lidos]);
  /* Na ordem da prévia, que é a das datas: a renovação do mês seguinte precisa achar o cadastro
     que o TRT anterior criou. */
  const prontos = (previa?.planos || []).filter((p) => p.situacao === "pronto").map((p) => porNumero.get(p.numero)).filter(Boolean);
  const perguntas = (previa?.planos || []).filter((p) => perguntados.includes(p.numero));
  const semResposta = perguntas.filter((p) => p.situacao === "decidir");
  const noPrazo = perguntas.filter((p) => p.pessoas.some((x) => x.noPrazo));
  const importados = resultados.filter((r) => r.situacao === "importado");
  const comErro = resultados.filter((r) => r.situacao === "erro");
  const naoEntraram = resultados.filter((r) => ["decidir", "fora", "ja-importado"].includes(r.situacao));
  const semCopias = importados.filter((r) => r.semCopias).map((r) => ({ ...r, mensagem: r.semCopias }));

  return (
    <>
      <Caixa icon={Upload} titulo="PDFs dos TRTs">
        {fase === "vazio" && (
          <>
            <p style={texto}>
              O sistema lê cada TRT, acha o cliente (ou cria o cadastro), guarda o PDF no lugar certo e lança a taxa.
              Antes de gravar, você confere tudo. Se algo sair errado, dá para desfazer.
            </p>
            <AreaDeSoltar aoSoltar={soltar} />
          </>
        )}
        {fase === "lendo" && (progresso.total ? <Barra {...progresso} rotulo="Lendo os TRTs:" /> : <p style={{ ...texto, margin: 0 }}><Loader2 size={15} className="spin" style={{ verticalAlign: -3 }} /> Abrindo os arquivos…</p>)}
        {fase === "importando" && (
          <>
            <Barra {...progresso} rotulo="Guardando os TRTs:" />
            <p style={{ ...texto, margin: "10px 0 0" }}>Não feche nem saia desta tela até terminar.</p>
          </>
        )}
        {fase === "conferir" && !resumo && (
          <>
            <p style={texto}>{plural(lidos.length, "TRT foi lido", "TRTs foram lidos")}, mas o sistema não respondeu a tempo de mostrar para onde eles vão.</p>
            <button type="button" style={btn} disabled={planejando} onClick={() => planejar(lidos, escolhas, true)}><RefreshCcw size={15} className={planejando ? "spin" : ""} /> Tentar de novo</button>
          </>
        )}
        {fase === "conferir" && resumo && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
              <Numero valor={resumo.porDestino.reforma} rotulo="TRTs de reforma" detalhe="vão para Documentação" />
              <Numero valor={resumo.porDestino["vistoria-individual"] + resumo.porDestino["vistoria-multipla"]} rotulo="TRTs de vistoria" detalhe="vão para ARTs de vistoria" />
              <Numero valor={resumo.cadastrosNovos} rotulo="clientes novos na base antiga" cor={VERDE} detalhe={`e ${resumo.naFila} na Fila de espera`} />
              <Numero valor={resumo.cadastrosExistentes} rotulo="clientes que já estão no sistema" detalhe="só recebem o TRT" />
              {/* Sempre na tela, mesmo zerado: se surgisse ao responder "Deixar de fora", empurraria os
                  botões e o próximo clique cairia em outra resposta. */}
              <Numero valor={resumo.jaImportados + resumo.fora} rotulo="TRTs que não entram" cor="#5a6a80" detalhe={`${resumo.jaImportados} já no sistema, ${resumo.fora} de fora`} />
            </div>
            {falhas.length > 0 && (
              <div style={{ background: "#FDECEC", borderRadius: 10, padding: "10px 12px", marginTop: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#A12020", marginBottom: 4 }}>{plural(falhas.length, "arquivo não pôde ser lido", "arquivos não puderam ser lidos")}</div>
                <ListaDeFalhas itens={falhas} />
              </div>
            )}
            <div style={{ marginTop: 12 }}><AreaDeSoltar aoSoltar={soltar} pequena /></div>
          </>
        )}
        {fase === "pronto" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 700, color: importados.length ? VERDE : AMBAR, marginBottom: 10 }}>
              {importados.length ? <Check size={18} /> : <AlertTriangle size={18} />}
              {importados.length ? `${plural(importados.length, "TRT guardado", "TRTs guardados")} no sistema` : "Nenhum TRT foi guardado"}
            </div>
            {importados.length > 0 && (
              <p style={texto}>
                {plural(importados.reduce((s, r) => s + (r.criados || 0), 0), "cadastro criado", "cadastros criados")}. As reformas estão em <strong>Documentação</strong>,
                as vistorias em <strong>ARTs de vistoria</strong>, e cada cliente em <strong>Perfil do cliente</strong>.
                Na ART coletiva, cada cliente recebe no portal a própria cópia, com os dados dos outros em asteriscos.
              </p>
            )}
            {/* As duas telas abrem só com o que pede trabalho. Sem este aviso, quem acabou de importar
                vai até lá, não vê nada novo e acha que não entrou. */}
            {importados.some((r) => r.criados > 0) && (
              <p style={texto}>
                Os antigos começam escondidos. Para ver: em Documentação, marque “Mostrar também os da base antiga”; em ARTs de vistoria, desmarque “Só com pendência”.
              </p>
            )}
            {semCopias.length > 0 && (
              <div style={{ background: "#FFF4E0", borderRadius: 10, padding: 12, marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#8a5300", marginBottom: 6 }}>
                  {plural(semCopias.length, "ART coletiva foi guardada, mas os clientes não vão recebê-la", "ARTs coletivas foram guardadas, mas os clientes não vão recebê-las")}
                </div>
                <ListaDeFalhas itens={semCopias} />
                <div style={{ fontSize: 12.5, color: "#8a5300", marginTop: 6 }}>Em ARTs de vistoria, troque o arquivo pelo PDF baixado do site do conselho.</div>
              </div>
            )}
            {comErro.length > 0 && (
              <div style={{ background: "#FDECEC", borderRadius: 10, padding: 12, marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#A12020", marginBottom: 6 }}>{plural(comErro.length, "TRT não entrou", "TRTs não entraram")}</div>
                <ListaDeFalhas itens={comErro} />
                <button type="button" style={{ ...btnLeve, marginTop: 10 }} onClick={() => importar(prontos.filter((l) => comErro.some((r) => r.numero === l.trt.numero)))}><RefreshCcw size={14} /> Tentar de novo</button>
              </div>
            )}
            {naoEntraram.length > 0 && (
              <div style={{ background: "#FFF4E0", borderRadius: 10, padding: 12, marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#8a5300", marginBottom: 6 }}>{plural(naoEntraram.length, "TRT ficou de fora", "TRTs ficaram de fora")}</div>
                <ListaDeFalhas itens={naoEntraram} />
              </div>
            )}
            <button type="button" style={btnLeve} onClick={recomecar}><Upload size={14} /> Importar outros PDFs</button>
          </>
        )}
      </Caixa>

      {fase === "vazio" && falhas.length > 0 && (
        <Caixa icon={AlertTriangle} cor={VERMELHO} titulo="Nenhum TRT foi lido"><ListaDeFalhas itens={falhas} /></Caixa>
      )}

      {fase === "conferir" && resumo && (
        <>
          {perguntas.length > 0 && (
            <Caixa icon={HelpCircle} cor={AMBAR} titulo={semResposta.length ? `${plural(semResposta.length, "TRT precisa", "TRTs precisam")} da sua resposta` : "Suas respostas"}>
              <p style={texto}>
                Estes TRTs ainda estão no prazo ou deixaram dúvida, e só você sabe a resposta.
                O que ficar sem resposta não entra agora: você pode soltar o PDF de novo depois.
              </p>
              {noPrazo.length > 1 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12, fontSize: 13, color: "#4a5a70" }}>
                  Responder todos de uma vez:
                  {RESPOSTAS.map(([chave, rotulo]) => (
                    <button key={chave} type="button" style={btnLeve} onClick={() => responder(noPrazo, chave)}>{rotulo}</button>
                  ))}
                </div>
              )}
              <div style={{ display: "grid", gap: 10 }}>
                {perguntas.map((p) => <Pergunta key={p.numero} plano={p} escolhas={escolhas} responder={responder} escolherPessoa={escolherPessoa} />)}
              </div>
            </Caixa>
          )}

          {resumo.semEmpreendimento.length > 0 && (
            <Caixa icon={Building2} titulo="Que prédio é este?">
              <p style={texto}>
                Estes TRTs só trazem o endereço. Escreva o nome do empreendimento uma vez e ele vale para todos os clientes
                de lá. Se não souber, deixe em branco: dá para corrigir depois no cadastro.
              </p>
              <datalist id="predios-dos-trts">{oficiais.map((o) => <option key={o} value={o} />)}</datalist>
              <div style={{ display: "grid", gap: 8, maxHeight: 420, overflowY: "auto" }}>
                {resumo.semEmpreendimento.map((e) => (
                  <NomeDoPredio key={e.chave} endereco={e} valor={escolhas.empreendimentos[e.chave] || ""} aoMudar={(nome) => mudar({ empreendimentos: { ...escolhas.empreendimentos, [e.chave]: nome } })} />
                ))}
              </div>
            </Caixa>
          )}

          {!prontos.length && !semResposta.length ? (
            <Caixa icon={Check} cor={VERDE} titulo="Nada novo para importar">
              <p style={texto}>Nenhum destes TRTs precisa entrar. O motivo de cada um está na lista abaixo.</p>
              <button type="button" style={btnLeve} onClick={recomecar}><Upload size={14} /> Importar outros PDFs</button>
            </Caixa>
          ) : (
          <Caixa icon={Check} cor={VERDE} titulo="Importar">
            <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
              {resumo.cadastrosNovos > 0 && <label style={{ display: "flex", gap: 9, fontSize: 13.5, color: "#4a5a70", cursor: "pointer", lineHeight: 1.45 }}>
                <input type="checkbox" checked={opcoes.pagos} style={{ marginTop: 3 }} onChange={(e) => setOpcoes({ ...opcoes, pagos: e.target.checked })} />
                <span><strong style={{ color: AZUL_MARINHO }}>Os clientes da base antiga já pagaram</strong> ({real(resumo.receita)} em serviços). Desmarcando, eles entram como Pendente.</span>
              </label>}
              {resumo.taxas.quantidade > 0 && <label style={{ display: "flex", gap: 9, fontSize: 13.5, color: "#4a5a70", cursor: "pointer", lineHeight: 1.45 }}>
                <input type="checkbox" checked={opcoes.taxas} style={{ marginTop: 3 }} onChange={(e) => setOpcoes({ ...opcoes, taxas: e.target.checked })} />
                <span><strong style={{ color: AZUL_MARINHO }}>Lançar as taxas dos TRTs em Despesas</strong> ({real(resumo.taxas.valor)} em {plural(resumo.taxas.quantidade, "taxa", "taxas")}).{resumo.taxasJaLancadas ? ` ${plural(resumo.taxasJaLancadas, "já estava lançada e não repete", "já estavam lançadas e não repetem")}.` : ""}</span>
              </label>}
            </div>
            <div style={{ background: "#FFF4E0", color: "#8a5300", borderRadius: 10, padding: "10px 12px", fontSize: 13, lineHeight: 1.5, marginBottom: 14 }}>
              Cada valor entra no mês em que o TRT foi emitido. Por isso os meses que já passaram vão mudar no Financeiro.
            </div>
            {confirmando ? (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: AZUL_MARINHO }}>Gravar {plural(prontos.length, "TRT", "TRTs")} no sistema?{semResposta.length ? ` ${plural(semResposta.length, "fica de fora, sem resposta", "ficam de fora, sem resposta")}.` : ""}</span>
                <button type="button" style={btn} disabled={planejando} onClick={() => importar(prontos)}>Sim, gravar</button>
                <button type="button" style={btnLeve} onClick={() => setConfirmando(false)}>Voltar</button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <button type="button" style={{ ...btn, opacity: planejando || !prontos.length ? 0.55 : 1 }} disabled={planejando || !prontos.length} onClick={() => setConfirmando(true)}>
                  {planejando ? <><Loader2 size={15} className="spin" /> Atualizando…</> : <><Upload size={15} /> Importar {plural(prontos.length, "TRT", "TRTs")}</>}
                </button>
                <button type="button" style={btnLeve} onClick={recomecar}><X size={14} /> Cancelar</button>
              </div>
            )}
          </Caixa>
          )}

          <TabelaDosTrts planos={previa.planos} escolhas={escolhas} escolherPessoa={escolherPessoa} />
        </>
      )}

      {lotes.length > 0 && ["vazio", "pronto"].includes(fase) && <Historico lotes={lotes} desfazer={desfazer} desfazendo={desfazendo} />}
    </>
  );
}

/* Digita livre e só refaz a prévia ao sair do campo: são dezenas de campos, e cada letra
   recalcularia centenas de TRTs. */
function NomeDoPredio({ endereco, valor, aoMudar }) {
  const [nome, setNome] = useState(valor);
  useEffect(() => { setNome(valor); }, [valor]);
  const guardar = () => { if (nome.trim() !== valor) aoMudar(nome.trim()); };
  return (
    <label style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 8, alignItems: "center", fontSize: 13 }}>
      <span><strong>{endereco.endereco}</strong> <span style={{ color: "#65758b" }}>· {plural(endereco.clientes, "cliente", "clientes")}</span></span>
      <span>
        <input style={inp} list="predios-dos-trts" placeholder="Nome do prédio" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={guardar} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        {endereco.sugestao && nome === endereco.sugestao && <span style={{ ...miudo, fontSize: 12 }}>Nome que está em outro TRT deste endereço. Confira.</span>}
      </span>
    </label>
  );
}

function Historico({ lotes, desfazer, desfazendo }) {
  const [confirmar, setConfirmar] = useState(false);
  return (
    <Caixa icon={History} titulo="Importações feitas">
      <div style={{ display: "grid", gap: 8 }}>
        {lotes.map((l) => (
          <div key={l.lote} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", borderBottom: `1px solid ${CINZA_CLARO}`, paddingBottom: 8, fontSize: 13 }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <strong style={{ color: AZUL_MARINHO }}>{new Date(l.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</strong>{l.por && ` · ${l.por}`}
              <div style={{ color: "#65758b" }}>{plural(l.trts, "TRT", "TRTs")}, {plural(l.cadastros, "cadastro criado", "cadastros criados")}, {plural(l.taxas, "taxa lançada", "taxas lançadas")}</div>
            </div>
            {l.podeDesfazer && !confirmar && <button type="button" style={btnLeve} onClick={() => setConfirmar(true)}><Undo2 size={14} /> Desfazer</button>}
            {l.podeDesfazer && confirmar && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span>Apagar o que esta importação criou?</span>
                <button type="button" style={{ ...btn, padding: "7px 12px", fontSize: 13, background: VERMELHO }} disabled={desfazendo} onClick={() => desfazer(l.lote).then(() => setConfirmar(false))}>
                  {desfazendo ? <><Loader2 size={14} className="spin" /> Desfazendo…</> : "Sim, desfazer"}
                </button>
                <button type="button" style={btnLeve} disabled={desfazendo} onClick={() => setConfirmar(false)}>Não</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <p style={{ ...texto, fontSize: 12.5, margin: "10px 0 0" }}>Desfazer apaga os cadastros, as ARTs e as taxas que a importação criou. Cadastro que já foi usado depois fica.</p>
    </Caixa>
  );
}
