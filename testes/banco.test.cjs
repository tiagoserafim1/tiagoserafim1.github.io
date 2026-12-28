// Compara a versão do site com a saída do programa Java de verdade.
// Rodar: node testes/banco.test.cjs
// Para gerar de novo a saída esperada: java MenuBanco < testes/banco-entrada.txt > testes/banco-java.txt
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { menuBanco } = require('../js/banco.js');
const ler = f => readFileSync(__dirname + '/' + f, 'utf8').replace(/\r/g, '').trimEnd().split('\n');

// O site corrige a escrita destas mensagens; as regras são as mesmas.
const correcoes = [
  ['da conta sua conta:', 'da sua conta:'], ['transferir para:', 'transferir para: '], ['Transferencia', 'Transferência'],
  ['Bem vindo', 'Bem-vindo'], ['já existe', 'Já existe'], ['! o novo saldo', '! O novo saldo']
];
const esperado = ler('banco-java.txt').map(l => correcoes.reduce((t, [de, para]) => t.replace(de, para), l));
// No Java, a opção "2 - Sair" imprime "Opção inválida!" antes de fechar. O site não repete isso.
assert.strictEqual(esperado.pop(), 'Opção inválida!');

const saida = [];
const programa = menuBanco([], t => saida.push(...t.split('\n')));
let passo = programa.next();
for (const linha of ler('banco-entrada.txt')) {
  assert.ok(!passo.done, 'o programa terminou antes da entrada acabar');
  passo = programa.next(passo.value.pede === 'nome' ? linha : Number(linha.replace(',', '.')));
}
assert.ok(passo.done);
assert.deepStrictEqual(saida, esperado);
console.log('ok: ' + saida.length + ' linhas iguais às do programa em Java');
