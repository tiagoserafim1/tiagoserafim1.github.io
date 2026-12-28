/* Regras do sistema bancário, portadas de Conta.java e MenuBanco.java
   (https://github.com/tiagoserafim1/banco-java).
   Cada `yield` ocupa o lugar de um sc.nextInt(), sc.nextDouble() ou sc.nextLine(). */
(function (global) {
  'use strict';

  const MENU = [
    '╔══════════════════════════╗',
    '║       BANCO DIGITAL      ║',
    '╠══════════════════════════╣',
    '║  1 - Criar conta         ║',
    '║  2 - Sair                ║',
    '║  3 - Informações         ║',
    '║  4 - Sacar               ║',
    '║  5 - Depositar           ║',
    '║  6 - Transferir          ║',
    '║  7 - Extrato             ║',
    '╚══════════════════════════╝'
  ].join('\n');

  // Escreve o número como o Java escreve um double: 500.0, 349.5, 1.0E7
  function comoDouble(n) {
    if (Math.abs(n) < 1e7) return Number.isInteger(n) ? n + '.0' : String(n);
    const [m, e] = n.toExponential().split('e+');
    return (m.includes('.') ? m : m + '.0') + 'E' + e;
  }

  class Conta {
    #saldo; #senha;
    constructor(nome, saldo, numeroConta, senha) {
      this.nome = nome;
      this.numeroConta = numeroConta;
      this.extrato = [];
      this.#saldo = saldo;
      this.#senha = senha;
    }
    depositar(valor) {
      if (valor <= 0) return false;
      this.#saldo += valor;
      this.extrato.push('Depósito: +' + comoDouble(valor));
      return true;
    }
    sacar(valor) {
      if (valor <= 0 || this.#saldo < valor) return false;
      this.#saldo -= valor;
      this.extrato.push('Saque: -' + comoDouble(valor));
      return true;
    }
    transferirPara(recebe, valor) {
      if (valor <= 0 || this.#saldo < valor) return false;
      this.#saldo -= valor;
      recebe.#saldo += valor;
      this.extrato.push('Transferência enviada para: ' + recebe.nome + ' no valor de: -' + comoDouble(valor));
      recebe.extrato.push('Transferência recebida de: ' + this.nome + ' no valor de: +' + comoDouble(valor));
      return true;
    }
    verSaldo() { return this.#saldo; }
    verificarSenha(senha) { return this.#senha === senha; }
    toString() { return 'Nome: ' + this.nome + '\nNúmero da Conta: ' + this.numeroConta + '\nSaldo: ' + comoDouble(this.#saldo); }
  }

  const buscarConta = (contas, numero) => contas.find(c => c.numeroConta === numero) || null;

  // Três tentativas. Errou as três, a operação é bloqueada e volta ao menu.
  function* autenticarConta(contas, numero, escreve) {
    const conta = buscarConta(contas, numero);
    if (!conta) return null;
    let tentativas = 3;
    while (tentativas > 0) {
      escreve('Digite a senha:');
      const senha = yield { pede: 'senha', conta, tentativas };
      if (conta.verificarSenha(senha)) {
        escreve('Bem-vindo, ' + conta.nome);
        return conta;
      }
      tentativas--;
      escreve('Senha incorreta. Tentativas restantes: ' + tentativas);
    }
    escreve('Conta bloqueada!');
    return null;
  }

  function* menuBanco(contas, escreve) {
    let opcao = 0;
    while (opcao !== 2) {
      escreve(MENU);
      opcao = yield { pede: 'opcao' };

      if (opcao === 1) {
        escreve('Digite o nome da conta:');
        const nome = yield { pede: 'nome' };
        escreve('Digite o saldo:');
        const saldo = yield { pede: 'saldo' };
        escreve('Digite o número da conta:');
        const numero = yield { pede: 'numeroNovo' };
        if (buscarConta(contas, numero)) {
          escreve('Já existe uma conta com esse número. Tente novamente.');
          continue;
        }
        escreve('Digite a senha da conta:');
        const senha = yield { pede: 'senhaNova' };
        contas.push(new Conta(nome, saldo, numero, senha));
        escreve('Conta criada com sucesso!');

      } else if (opcao >= 3 && opcao <= 7) {
        escreve(opcao === 6 ? 'Digite o número da sua conta:' : 'Digite o número da conta:');
        const conta = yield* autenticarConta(contas, yield { pede: 'numero' }, escreve);
        if (!conta) {
          if (opcao !== 7) escreve('Acesso negado.'); // no extrato o programa volta direto ao menu
          continue;
        }
        if (opcao === 3) {
          escreve(conta.toString());
        } else if (opcao === 4) {
          escreve('Digite o valor que deseja sacar:');
          escreve(conta.sacar(yield { pede: 'saque', conta })
            ? 'Saque realizado! O novo saldo é: ' + comoDouble(conta.verSaldo())
            : 'Saldo insuficiente');
        } else if (opcao === 5) {
          escreve('Digite o valor que deseja depositar:');
          escreve(conta.depositar(yield { pede: 'deposito', conta })
            ? 'Depósito realizado! O novo saldo é: ' + comoDouble(conta.verSaldo())
            : 'Valor inválido');
        } else if (opcao === 6) {
          escreve('Digite o número da conta que deseja transferir:');
          const recebe = buscarConta(contas, yield { pede: 'destino', conta });
          if (!recebe) {
            escreve('Conta destino não encontrada');
          } else {
            escreve('Digite o valor que deseja transferir para: ' + recebe.nome);
            escreve(conta.transferirPara(recebe, yield { pede: 'transferencia', conta })
              ? 'Transferência realizada com sucesso! O novo saldo é: ' + comoDouble(conta.verSaldo())
              : 'Saldo insuficiente');
          }
        } else {
          conta.extrato.forEach(linha => escreve(linha));
          escreve('Saldo atual: R$' + comoDouble(conta.verSaldo()));
        }

      } else if (opcao !== 2) {
        escreve('Opção inválida!');
      }
    }
  }

  const Banco = { Conta, menuBanco };
  if (typeof module !== 'undefined' && module.exports) module.exports = Banco;
  else global.Banco = Banco;
})(typeof window !== 'undefined' ? window : globalThis);
