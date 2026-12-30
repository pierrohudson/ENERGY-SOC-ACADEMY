# Recursos hospedados no site

Coloque aqui PDFs, imagens e vídeos que os alunos devem ler/assistir dentro da
plataforma, sem custo do Firebase Storage.

## Como adicionar

1. Faça upload do arquivo por este repositório no GitHub (botão **Add file** →
   **Upload files**), dentro desta pasta `public/recursos/`.
2. No painel do administrador, em **Módulos → Arquivos, vídeos e links**, informe:
   - **Título do recurso**: nome exibido para o aluno.
   - **URL do recurso**: `recursos/nome-do-arquivo.pdf` (sem `https://`).
   - **Tipo**: detectar automaticamente (PDF e imagem são reconhecidos pela extensão).
3. Clique em **Adicionar por URL** e depois em **Salvar módulo**.

O aluno verá o arquivo embutido na página (PDF com navegação de páginas e
zoom do navegador, imagem ou vídeo) e poderá baixar com o botão **Baixar**.

## Alternativa: Google Drive (grátis)

1. Suba o arquivo no Google Drive.
2. Clique em **Compartilhar** → **Acesso geral** → **Qualquer pessoa com o link**.
3. Cole o link do Drive no campo **URL do recurso** (o PDF abre embutido,
   igual ao exemplo de visualização).

## Observações

- Use apenas dados fictícios; nunca suba logs reais de clientes nem credenciais.
- Arquivos grandes (vídeos longos) ficam melhores no Google Drive ou YouTube.
