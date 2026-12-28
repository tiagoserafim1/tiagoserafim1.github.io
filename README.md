# Meu portfólio

https://tiagoserafim1.github.io/

![Teclado gigante em 3D com o nome Tiago nas teclas](img/previa.jpg)

Meu site pessoal é um teclado gigante em 3D. As teclas levam aos meus projetos, à minha formação, às certificações e ao meu trabalho com vendas.

Os projetos dá para testar ali mesmo. O do banco segue as regras do meu [banco-java](https://github.com/tiagoserafim1/banco-java): se você errar a senha três vezes, a conta bloqueia. Na irrigação, que foi meu TCC em grupo, dá para secar a terra e ver a bomba ligar. E tem um monitor de temperatura e umidade. Nesses dois, os limites são só exemplos.

| | | | |
| --- | --- | --- | --- |
| ![Abertura do site no celular](capturas/inicio.jpg) | ![Simulação da irrigação](capturas/irrigacao.jpg) | ![Teclas com as logos da Cisco, FIAP e Fundação Bradesco](capturas/certificacoes.jpg) | ![Contatos](capturas/contato.jpg) |

## Como funciona

É HTML, CSS e JavaScript puro, sem framework. O teclado foi modelado no Blender com Python, e o navegador desenha ele com WebGL. A luz já vem calculada do Blender, então o celular não precisa fazer essa conta. O GSAP move a câmera conforme você rola a página.

Se o aparelho não roda 3D, aparecem imagens no lugar.

A cena está em `js/cena.js` e `js/teclado.js`, e as regras do banco em `js/banco.js`. Os scripts do Blender ficam na pasta `modelo`.

## Rodar

```
python -m http.server 8123
```

Depois é só abrir http://localhost:8123/.

O teste do banco compara a simulação com a saída do programa em Java:

```
node testes/banco.test.cjs
```

Na pasta `testes` tem mais dois, que usam Playwright.

## Créditos

Animação com [GSAP](https://gsap.com/) ([licença](https://gsap.com/standard-license)). As fontes são Atkinson Hyperlegible Next, JetBrains Mono e uma Routed Gothic modificada, todas com licença OFL (`fontes/OFL.txt`). As logos são da Cisco, da FIAP e da Fundação Bradesco.
