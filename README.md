# Nutrição em mãos

**Link publicado:** https://befoda.github.io/nutricao-em-maos/ (GitHub Pages, branch `main`, raiz `/` — mesmo fluxo do Life OS)

Aplicativo web para organizar a rotina de uma nutricionista: consultas, pacientes, fichas com alergias, planos alimentares, evolução, notas, pacotes, pagamentos e lista de compras.

- **Local + conta opcional (sync)**: funciona offline no aparelho (`localStorage`) e, se você entrar na conta, sincroniza na nuvem (Supabase) para ver os mesmos pacientes no tablet e no celular.
- **Privado por conta**: cada login só acessa os próprios dados (RLS no banco).
- Funciona offline depois do primeiro carregamento quando servido por HTTP/HTTPS (PWA).
- Visual dark glass com foto de fundo, luz de destaque e tipografia Albert Sans; rail lateral no desktop e dock flutuante no celular. 5 temas configuráveis.

## Como abrir (o jeito mais simples)

1. Baixe/mantenha esta pasta inteira junto (não separe os arquivos).
2. No celular ou computador, abra o arquivo `index.html` no navegador.
3. Pronto: já vem com **4 pacientes fictícios** de demonstração para você explorar.

> Para testar sem mexer nos seus dados reais, use o botão **Restaurar dados de exemplo** em `Mais → Configurações e dados`, ou **Apagar todos os dados** para começar do zero.

## Como usar no celular pela Wi-Fi (testar no próprio aparelho)

Abrir `index.html` direto do arquivo funciona, mas o **modo offline/PWA** só é ativado quando o site é servido por HTTP ou HTTPS. No computador na mesma rede Wi-Fi:

1. Abra o terminal nesta pasta e rode:
   ```
   python3 -m http.server 8000
   ```
   (Se `python3` não existir, tente `python -m http.server 8000`.)
2. Descubra o IP do computador na rede (ex.: `192.168.1.10`).
3. No celular conectado à mesma Wi-Fi, abra `http://192.168.1.10:8000`.
4. No Chrome: menu `⋮` → **Adicionar à tela inicial** / **Instalar app**.
   No iPhone (Safari): botão de compartilhar → **Adicionar à Tela de Início**.
5. Para parar o servidor, pressione `Ctrl+C` no terminal.

## Como publicar de graça (para acessar de qualquer lugar)

Qualquer hospedagem de arquivos estáticos serve este app — não precisa de backend.

### Opção 1: Netlify Drop (mais rápida, sem conta para testar)
1. Acesse `https://app.netlify.com/drop`.
2. Arraste **esta pasta inteira** para a página.
3. Abra o link gerado no celular e toque em **Adicionar à tela inicial**.
4. Guarde o link: ele é o endereço do seu app.

### Opção 2: GitHub Pages
1. Crie um repositório no GitHub e envie os arquivos desta pasta para a raiz do repositório (ou para uma pasta `docs/`).
2. Em **Settings → Pages**, escolha a branch (`main` ou `master`) e a pasta raiz (`/` ou `/docs`) e salve.
3. Use o link `https://SEU-USUARIO.github.io/NOME-DO-REPO/` no celular.

### Opção 3: Vercel
1. Acesse `https://vercel.com`, importe o repositório ou arraste a pasta.
2. Confirme com os valores padrão (sem comandos de build).
3. Abra o link gerado e instale na tela inicial do celular.

> **Importante sobre privacidade e backup:** cada navegador/aparelho/endereço tem seu próprio `localStorage`. Publicar o site **não** sincroniza nem expõe seus dados automaticamente — mas se você usar o mesmo app em dois lugares, os dados serão diferentes. Use **Exportar backup** (arquivo `.json`) em `Mais → Configurações e dados` para guardar ou transferir de aparelho. Guarde esse arquivo em local seguro, pois ele contém os dados dos pacientes.

## Personalizar nome, assinatura e cores

- **Pelo app:** `Mais → Configurações e dados` → altere **Nome da profissional**, **Título / especialidade**, **Assinatura do presente** e **Cor do tema**, depois toque em **Salvar configurações**.
- **Padrão de fábrica:** edite `js/config.js` (`professionalName`, `professionalRole`, `giftSignature`, `appName`, `defaultTheme`) antes de publicar. O nome "Maju" e a assinatura "Feito com carinho por Bernardo" são apenas valores iniciais editáveis — o app serve para qualquer nutricionista.

## O que cada tela faz

| Tela | Função |
|---|---|
| **Hoje** | Saudação, resumo do dia, consultas de hoje e próximas; toque no status da consulta para alternar entre Confirmada → Aguardando → Concluída → Faltou |
| **Pacientes** | Busca, ficha completa (alergias em destaque, planos, notas, evolução, pacotes, pagamentos) |
| **Plano** | Metas de kcal/P/C/G, refeições, alimentos do banco (111 itens com medidas caseiras e alérgenos), frase livre/ditado por voz, alerta de alergia, ajuste proporcional à meta, trocas equivalentes, exportação `.doc` e WhatsApp |
| **Evolução** | Medições de peso, cintura, massa magra e gordura com gráfico, variações e opção de esconder o peso (modo tendência) |
| **Mais** | Notas de consulta com **Anonimizar para IA**, Retornos, Pacotes, Pagamentos, Lista de compras, Configurações/Backup e aviso de privacidade |

### Fontes de composição de alimentos

Em `Plano → Adicionar alimento`, a busca pode consultar o banco local, Open Food Facts e USDA FoodData Central. O termo digitado é enviado somente à fonte escolhida; alimentos externos só entram no app depois de tocar em **Usar**, e ficam salvos no navegador com a fonte original. Open Food Facts é colaborativo, então confira o rótulo e a data. O USDA usa `DEMO_KEY` por padrão; uma chave opcional digitada na tela vale apenas durante a sessão e não é salva.

A TBCA abre no site oficial para consulta, sem copiar ou redistribuir seus dados. A TACO pode ser importada de um CSV UTF-8 exportado da planilha oficial, desde que contenha as colunas de descrição, energia (kcal), proteína, carboidrato e lipídeos. A importação guarda os macros por 100 g localmente. Para ambas, confira preparo e porção comestível na fonte.

## Arquivos

```
index.html            Estrutura da página
css/styles.css        Visual, 5 temas, responsividade e acessibilidade
js/config.js          Nome, assinatura, temas e título do app
js/data.js            Banco de alimentos + dados fictícios de exemplo
js/app.js             Toda a lógica, telas, cálculos, formulários e eventos
manifest.webmanifest  Metadados para instalar como app (PWA)
sw.js                 Cache simples para abrir offline
icons/icon.svg        Ícone vetorial
icons/icon-192.png    Ícone PNG para tela inicial
README.md             Este guia
```

## Fórmulas e referências

- **TMB (Taxa Metabólica Basal):** equação de Mifflin-St Jeor (1990) — referência geral usada em calculadoras de calorias (ex.: Healthline, revisado por nutricionista). Homens: `10 × peso + 6,25 × altura – 5 × idade + 5`; Mulheres: `10 × peso + 6,25 × altura – 5 × idade – 161`. Resultado em kcal/dia.
- **GET (Gasto Energético Total):** TMB × fator de atividade (referência geral da prática clínica): Sedentário 1,2 · Leve 1,375 · Moderado 1,55 · Muito ativo 1,725 · Extremamente ativo 1,9.
- **Aviso:** essas são estimativas de referência, não substituem a avaliação clínica individualizada da nutricionista.

## Aviso

Ferramenta de apoio à organização profissional. Não substitui avaliação clínica, julgamento nem responsabilidade da nutricionista. Os cálculos de planos usam a tabela de alimentos incluída (`js/data.js`), que pode ser ajustada conforme a referência que a profissional adotar.
