/* Endereço da API, num lugar só para todos os arquivos que falam com ela.

   No site publicado é o do próprio sistema, e não o de um provedor: site e API respondem no mesmo
   domínio, com o nginx encaminhando /api. Isso acaba com o CORS e, principalmente, tira o
   nome da hospedagem de dentro do código — aqui já esteve escrito o endereço do Render, e
   trocar de servidor obrigava a mexer no arquivo, buildar e publicar o front de novo.
   Hoje trocar de servidor é uma mudança de DNS. Ver CLAUDE.md.

   Rodando no computador (npm run dev), é a API do computador. Já foi a de produção: um teste
   gravava nos dados de verdade sem ninguém perceber (auditoria de 26/12/2026). Para apontar para
   outro lugar de propósito, VITE_API_URL num .env.local. */
export const API_URL = import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? "http://localhost:3001" : "https://sistema.fnedificacoes.com.br");
