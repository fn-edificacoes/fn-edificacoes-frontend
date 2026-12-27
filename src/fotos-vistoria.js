/* ============================================================================
   Fotos da vistoria: da câmera ao servidor, uma por vez.

   Por que existe: o laudo ia para a gerência num pedido só, com todas as fotos dentro.
   Passando de 10 MB o servidor recusava (umas 25 fotos), e com o sinal fraco de dentro do
   apartamento o envio não terminava no limite de um minuto e recomeçava do zero.

   Agora cada foto:
   1. é reduzida assim que entra (reduzirFoto): a câmera entrega 3 a 8 MB, o laudo usa 0,3;
   2. vai sozinha para o servidor, que devolve o código dela (POST /api/vistoria/:id/fotos);
   3. entra no laudo como "foto:<código>", e o envio final leva só texto.

   A tela continua com a imagem de verdade na mão, porque sem internet não há outra. Quem
   vira código é a cópia que está sendo enviada. `enviadas` é a memória do que já foi:
   { impressão da imagem: código }. Fica guardada junto do rascunho, para quem perdeu o
   sinal na foto 18 de 30 continuar da 19.

   Este arquivo não conhece rota nem sessão: recebe as funções de envio prontas.
   ========================================================================== */

const LADO_MAXIMO = 1600;
const QUALIDADE = 0.82;
/* Rascunho de antes da redução na entrada guarda a foto como saiu da câmera. Acima disto ela é
   reduzida na hora de enviar; abaixo já passou por aqui, e reduzir de novo só tiraria nitidez. */
const GRANDE_DEMAIS = 1400000;

const ehLocal = (valor) => typeof valor === "string" && valor.startsWith("data:");
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

function abrirImagem(origem) {
  const endereco = typeof origem === "string" ? origem : URL.createObjectURL(origem);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível abrir esta foto. Escolha uma em JPG ou PNG, ou tire de novo."));
    img.src = endereco;
  }).finally(() => { if (endereco !== origem) URL.revokeObjectURL(endereco); });
}

/* Arquivo da câmera ou da galeria (ou imagem já em texto) -> JPEG do tamanho que o laudo usa.
   Foto que o navegador não abre vira erro, e não a original de volta: era assim que um formato
   desconhecido chegava ao laudo e sumia do PDF sem ninguém saber.
   Chame uma por vez: abrir dez fotos de 12 megapixels juntas derruba a aba em celular simples. */
export async function reduzirFoto(origem, lado = LADO_MAXIMO) {
  const img = await abrirImagem(origem);
  const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
  tela.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const pincel = tela.getContext("2d");
  // JPEG não tem transparência: sem o fundo, a parte transparente de um PNG sairia preta.
  if (pincel) { pincel.fillStyle = "#fff"; pincel.fillRect(0, 0, tela.width, tela.height); pincel.drawImage(img, 0, 0, tela.width, tela.height); }
  const pronta = pincel ? tela.toDataURL("image/jpeg", QUALIDADE) : "";
  // Celular sem memória devolve uma imagem vazia em vez de dar erro.
  if (pronta.length < 200) throw new Error("O celular ficou sem memória para esta foto. Feche outros aplicativos e tente de novo.");
  return pronta;
}

/* Uma impressão curta da imagem, para reconhecer a mesma foto. Conta simples, e não o
   crypto do navegador, que só existe em endereço https (não existiria no teste pela rede local). */
export function chaveDaFoto(texto) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}-${texto.length.toString(36)}`;
}

/* Tenta de novo sozinho o que é passageiro: sem resposta, servidor reiniciando, sinal caindo.
   Mandar a mesma foto duas vezes não duplica nada (o servidor devolve o mesmo código). */
export async function insistir(fazer, esperas = [1500, 4000]) {
  for (let tentativa = 0; ; tentativa++) {
    try { return await fazer(); } catch (e) {
      const passageiro = !e?.status || e.status === 408 || e.status === 429 || e.status >= 500;
      if (!passageiro || tentativa >= esperas.length) throw e;
      await esperar(esperas[tentativa]);
    }
  }
}

const comNumero = (i) => String(i + 1).padStart(2, "0");

/* O salvamento automático e o botão "Enviar" podem querer a mesma foto ao mesmo tempo: o segundo
   espera o envio do primeiro em vez de mandar outra vez. */
const aCaminho = new WeakMap();

/* Devolve o laudo com cada imagem local trocada pelo código dela, enviando antes as que faltam. */
export async function trocarFotosPorCodigos({ dados = {}, itens = [], enviadas, enviarFoto, aoAvancar }) {
  const locais = new Map(); // imagem -> { chave, onde }
  const anotar = (valor, onde) => { if (ehLocal(valor) && !locais.has(valor)) locais.set(valor, { chave: chaveDaFoto(valor), onde }); };
  anotar(dados?.fotoCliente, "a foto com o cliente");
  itens.forEach((item, i) => (item?.fotos || []).forEach((f) => anotar(f, `uma foto do item ${comNumero(i)}`)));

  if (!aCaminho.has(enviadas)) aCaminho.set(enviadas, new Map());
  const emCurso = aCaminho.get(enviadas);
  const faltam = [...locais].filter(([, foto]) => !enviadas[foto.chave]);
  let feitas = 0;
  if (faltam.length) aoAvancar?.({ feitas, total: faltam.length });
  for (const [imagem, { chave, onde }] of faltam) {
    if (!enviadas[chave]) {
      if (!emCurso.has(chave)) {
        emCurso.set(chave, (async () => {
          const pronta = imagem.length > GRANDE_DEMAIS ? await reduzirFoto(imagem) : imagem;
          enviadas[chave] = await insistir(() => enviarFoto(pronta));
        })().finally(() => emCurso.delete(chave)));
      }
      try { await emCurso.get(chave); } catch (e) {
        const falha = new Error(`Não foi possível enviar ${onde}. ${e.message}`);
        falha.status = e.status;
        throw falha;
      }
    }
    feitas += 1;
    aoAvancar?.({ feitas, total: faltam.length });
  }

  const trocar = (valor) => (locais.has(valor) ? `foto:${enviadas[locais.get(valor).chave]}` : valor);
  return {
    dados: { ...dados, fotoCliente: trocar(dados?.fotoCliente) || null },
    itens: itens.map((item) => ({ ...item, fotos: (item.fotos || []).map(trocar) })),
  };
}

/* As fotos e depois o laudo. Se o servidor responder que não tem alguma delas (rascunho muito
   antigo, cuja foto já foi descartada lá), esquece aquele código e manda a imagem de novo. */
export async function enviarComFotos({ dados, itens, enviadas, enviarFoto, enviarLaudo, aoAvancar }) {
  for (let volta = 0; ; volta++) {
    const laudo = await trocarFotosPorCodigos({ dados, itens, enviadas, enviarFoto, aoAvancar });
    try { return await enviarLaudo(laudo); } catch (e) {
      const sumiram = new Set(e?.corpo?.fotosFaltando || []);
      const esquecer = Object.keys(enviadas).filter((chave) => sumiram.has(enviadas[chave]));
      if (volta > 0 || !esquecer.length) throw e;
      esquecer.forEach((chave) => { delete enviadas[chave]; });
    }
  }
}

/* Foto que veio do servidor chega como endereço que vale uma hora. No rascunho guardado ontem ele
   já venceu: a tela mostraria a imagem quebrada (o envio não sofre, o servidor lê o código que
   está no endereço). Troca pelo endereço novo da mesma foto, se alguma das `fontes` o trouxer.
   Devolve os mesmos objetos quando não há o que trocar. */
const ENDERECO = /\/api\/arquivos\/(?:foto|foto-vistoria)\/([^/?#]+)/;
const codigoDoEndereco = (valor) => (typeof valor === "string" && !ehLocal(valor) ? ENDERECO.exec(valor)?.[1] || null : null);

export function renovarEnderecos({ dados = {}, itens = [] }, ...fontes) {
  const novos = new Map();
  const anotar = (valor) => { const codigo = codigoDoEndereco(valor); if (codigo) novos.set(codigo, valor); };
  fontes.filter(Boolean).forEach((f) => {
    anotar(f.dados?.fotoCliente);
    (f.itens || []).forEach((item) => (item?.fotos || []).forEach(anotar));
  });
  const trocar = (valor) => novos.get(codigoDoEndereco(valor)) || valor;
  const itensNovos = itens.map((item) => {
    const fotos = (item?.fotos || []).map(trocar);
    return fotos.some((f, i) => f !== item.fotos[i]) ? { ...item, fotos } : item;
  });
  const fotoCliente = trocar(dados.fotoCliente);
  return {
    dados: fotoCliente === dados.fotoCliente ? dados : { ...dados, fotoCliente },
    itens: itensNovos.some((item, i) => item !== itens[i]) ? itensNovos : itens,
  };
}
