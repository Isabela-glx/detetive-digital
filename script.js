import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// CONFIGURAÇÃO DO SUPABASE
const SUPABASE_URL = "https://atiqyfkcpdjhccvlxkzi.supabase.co";
const SUPABASE_KEY = "sb_publishable_z5fRG2qA0tPsxK6zUCdFzA_FE61z89y";

// CONEXÃO COM O BANCO DE DADOS
const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

console.log("Detetive Digital conectado ao Supabase!");


// =====================================
// AUTENTICAÇÃO ANÔNIMA DOS JOGADORES
// =====================================

async function conectarJogador() {
    const { data: sessao, error: erroSessao } =
        await supabase.auth.getSession();

    if (erroSessao) throw erroSessao;

    if (sessao.session) {
    console.log("Jogador já está conectado!");
    console.log("ID:", sessao.session.user.id);

    return sessao.session.user;
    }

    const { data, error } =
        await supabase.auth.signInAnonymously();

    if (error) throw error;

    console.log("Jogador conectado!");
    console.log("ID:", data.user.id);

    return data.user;
}

const jogadorConectado = conectarJogador().catch(erro => {
    console.error("Erro na autenticação:", erro);
    return null;
});

window.addEventListener("load", () => {
    recuperarSalaAoAbrir();
});


// =====================================
// COMUNICAÇÃO COM AS FUNÇÕES DO SUPABASE
// =====================================

async function chamarFuncaoSala(dados) {
    const jogador = await jogadorConectado;

    if (!jogador) {
        throw new Error("Não foi possível autenticar o jogador.");
    }

    const { data: sessao, error: erroSessao } =
        await supabase.auth.getSession();

    if (erroSessao) throw erroSessao;

    if (!sessao.session) {
        throw new Error("Sessão não encontrada. Atualize a página.");
    }

    if (sessao.session.user.id !== jogador.id) {
        throw new Error("O usuário autenticado mudou. Atualize a página.");
    }

    const { data, error } = await supabase.functions.invoke(
        "gerenciar-sala",
        {
            body: dados,
            headers: {
                Authorization: `Bearer ${sessao.session.access_token}`
            }
        }
    );

    if (error) {
        console.error("Erro retornado pelo Supabase:", error);

        if (error.context) {
            const detalhes = await error.context.clone().json()
                .catch(() => null);

            console.error("Detalhes da Edge Function:", detalhes);

            throw new Error(
                detalhes?.error || error.message
            );
        }

        throw error;
    }

    if (data.error) {
        throw new Error(data.error);
    }

    return data;
}


function renderizarListaJogadores(listaJogadores) {
    const lista = document.getElementById("listaJogadores");
    const contador = document.getElementById("contadorJogadores");

    lista.innerHTML = "";

    listaJogadores.forEach(jogador => {
        const nome = jogador.name || jogador.nome || jogador.player_name || "Jogador";

        const item = document.createElement("li");
        item.textContent = nome;

        if (jogador.is_host || jogador.isHost || jogador.host) {
            item.textContent += " - Anfitrião";
        }

        lista.appendChild(item);
    });

    contador.textContent =
        `${listaJogadores.length} de ${quantidadeJogadores} jogadores`;
}

function iniciarAtualizacaoJogadores() {
    if (atualizarJogadoresTimer) {
        clearInterval(atualizarJogadoresTimer);
    }

    atualizarListaJogadores();

    atualizarJogadoresTimer = setInterval(
        atualizarListaJogadores,
        3000
    );
}

async function atualizarListaJogadores() {
    if (!salaAtual || !salaAtual.id) return;

    try {
        const resultado = await chamarFuncaoSala({
            action: "listar",
            roomId: salaAtual.id
        });

        if (!resultado || !resultado.success) return;

        if (resultado.status === "finished") {

    if (atualizarJogadoresTimer) {
        clearInterval(atualizarJogadoresTimer);
        atualizarJogadoresTimer = null;
    }

    salaAtual = null;
    jogadores = [];
    minhasCartas = [];
    cartasReservadas = [];
    consultaRealizada = false;

    mostrarTela("inicio");

    alert("O anfitrião encerrou a partida.");

    return;
}

        renderizarListaJogadores(resultado.players || []);

        if (
            resultado.status === "in_progress" &&
            !document.getElementById("sala").classList.contains("escondido")
        ) {
            const cartasResultado = await chamarFuncaoSala({
                action: "minhas_cartas",
                roomId: salaAtual.id
            });

            if (!cartasResultado || !cartasResultado.success) return;

            minhasCartas = cartasResultado.cards.map(carta => ({
                nome: carta.name,
                categoria: carta.category,
                imagem: carta.image
            }));

            criarBlocoNotas();
            exibirMinhasCartas();
            mostrarTela("jogo");
        }

    } catch (erro) {
        console.error("Erro ao atualizar jogadores:", erro);
    }
}




async function recuperarSalaAoAbrir() {
    try {
        const usuario = await jogadorConectado;

        if (!usuario) return;

        const resultado = await chamarFuncaoSala({
            action: "recuperar"
        });

        if (!resultado || !resultado.room) return;

        salaAtual = resultado.room;

        nomeJogadorAtual =
            resultado.player?.name || "";

        souAnfitriao =
            salaAtual.host_id === usuario.id;

        quantidadeJogadores =
            salaAtual.max_players || 2;

        document.getElementById("codigoSala").textContent =
            salaAtual.code;

        renderizarListaJogadores(resultado.players || []);

        if (salaAtual.status === "in_progress") {
            const cartasResultado = await chamarFuncaoSala({
                action: "minhas_cartas",
                roomId: salaAtual.id
            });

            if (!cartasResultado || !cartasResultado.success) {
                alert("Não foi possível recuperar suas cartas.");
                return;
            }

            minhasCartas = cartasResultado.cards.map(carta => ({
                nome: carta.name,
                categoria: carta.category,
                imagem: carta.image
            }));

            criarBlocoNotas();
            exibirMinhasCartas();

            mostrarTela("jogo");

            iniciarAtualizacaoJogadores();

            console.log("Partida e cartas recuperadas com sucesso!");
            return;
        }

        iniciarAtualizacaoJogadores();
        mostrarTela("sala");

        console.log("Sala recuperada com sucesso!");

    } catch (erro) {
        console.error("Erro ao recuperar sala:", erro);
    }
}




// ==============================
// CONTROLE DAS TELAS
// ==============================

const telas = document.querySelectorAll(".tela");

function mostrarTela(id) {
    telas.forEach(tela => tela.classList.add("escondido"));
    document.getElementById(id).classList.remove("escondido");

    const aviso = document.getElementById("avisoAnfitriao");

    console.log("TELA:", id);
    console.log("SOU ANFITRIÃO:", souAnfitriao);
    console.log("AVISO ENCONTRADO:", !!aviso);

    if (aviso) {
        aviso.classList.toggle("escondido", id !== "jogo" || !souAnfitriao);
    }
}


// ==============================
// CADASTRO DAS 21 CARTAS
// ==============================

const cartas = [
    // PERSONAGENS
    // PERSONAGENS
    { nome: "Prof. Ameixa", categoria: "pessoa", imagem: "ameixa" },
    { nome: "Sra. Pavão", categoria: "pessoa", imagem: "pavao" },
    { nome: "Chefe White", categoria: "pessoa", imagem: "white" },
    { nome: "Srta. Escarlate", categoria: "pessoa", imagem: "escarlate" },
    { nome: "Cel. Mostarda", categoria: "pessoa", imagem: "mostarda" },
    { nome: "Prefeito Green", categoria: "pessoa", imagem: "green" },

    // ARMAS
    { nome: "Faca", categoria: "arma", imagem: "faca" },
    { nome: "Cano", categoria: "arma", imagem: "cano" },
    { nome: "Revólver", categoria: "arma", imagem: "revolver" },
    { nome: "Corda", categoria: "arma", imagem: "corda" },
    { nome: "Chave Inglesa", categoria: "arma", imagem: "chave inglesa" },
    { nome: "Castiçal", categoria: "arma", imagem: "castical" },

    // LOCAIS
    { nome: "Hall", categoria: "local", imagem: "hall" },
    { nome: "Biblioteca", categoria: "local", imagem: "biblioteca" },
    { nome: "Sala", categoria: "local", imagem: "sala" },
    { nome: "Cozinha", categoria: "local", imagem: "cozinha" },
    { nome: "Sala de Música", categoria: "local", imagem: "sala de musica" },
    { nome: "Salão de Festas", categoria: "local", imagem: "salao de festas" },
    { nome: "Escritório", categoria: "local", imagem: "escritorio" },
    { nome: "Sala de Jantar", categoria: "local", imagem: "sala de jantar" },
    { nome: "Salão de Jogos", categoria: "local", imagem: "salao de jogos" }
];


// ==============================
// DADOS DA PARTIDA
// ==============================

let quantidadeJogadores = 2;
let jogadores = [];
let minhasCartas = [];
let cartasReservadas = [];
let consultaRealizada = false;
let salaAtual = null;
let nomeJogadorAtual = "";
let souAnfitriao = false;
let atualizarJogadoresTimer = null;


// ==============================
// EMBARALHAR CARTAS
// ==============================

function embaralhar(lista) {
    const resultado = [...lista];

    for (let i = resultado.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [resultado[i], resultado[j]] =
        [resultado[j], resultado[i]];
    }

    return resultado;
}


// ==============================
// SELECIONAR CARTAS RESERVADAS
// UMA DE CADA CATEGORIA
// ==============================

function selecionarCartasReservadas() {

    const categorias = ["arma", "pessoa", "local"];
    const reservadas = [];

    categorias.forEach(categoria => {

        const disponiveis = cartas.filter(
            carta => carta.categoria === categoria
        );

        const sorteadas = embaralhar(disponiveis);

        reservadas.push(sorteadas[0]);
    });

    return reservadas;
}


// ==============================
// DISTRIBUIR AS 18 CARTAS
// ==============================

function distribuirCartas() {

    cartasReservadas = selecionarCartasReservadas();

    const restantes = cartas.filter(
        carta => !cartasReservadas.includes(carta)
    );

    const baralho = embaralhar(restantes);

    jogadores = Array.from(
        { length: quantidadeJogadores },
        (_, i) => ({
            nome: `Jogador ${i + 1}`,
            cartas: []
        })
    );

    baralho.forEach((carta, indice) => {

        jogadores[indice % quantidadeJogadores]
            .cartas.push(carta);

    });

    minhasCartas = jogadores[0].cartas;

    consultaRealizada = false;

    document.getElementById("reservadas").classList.add("escondido");

    exibirMinhasCartas();

    console.log("Cartas reservadas:", cartasReservadas);
    console.log("Jogadores:", jogadores);
}


// ==============================
// EXIBIR CARTAS
// ==============================

function exibirCartas(lista, elemento) {

    elemento.innerHTML = "";

    lista.forEach((carta, indice) => {

        const div = document.createElement("div");
        div.className = "carta";

        const img = document.createElement("img");
        img.src = `assets/cards/${carta.imagem}.png`;
        img.alt = carta.nome;

        const nome = document.createElement("strong");
        nome.className = "nome-carta";
        nome.textContent = carta.nome;

        const botao = document.createElement("button");
        botao.className = "botao-ocultar-carta";
        botao.textContent = "Ocultar carta";

        let oculta = false;

        botao.onclick = () => {

            oculta = !oculta;

            img.classList.toggle("oculta", oculta);
            nome.classList.toggle("oculto", oculta);

            botao.textContent = oculta
                ? "Mostrar carta"
                : "Ocultar carta";
        };

        img.onerror = () => {
            img.style.display = "none";
        };

        div.appendChild(img);
        div.appendChild(nome);
        div.appendChild(botao);

        elemento.appendChild(div);

    });
}


function exibirMinhasCartas() {

    exibirCartas(
        minhasCartas,
        document.getElementById("minhasCartas")
    );

}


// ==============================
// BLOCO DE ANOTAÇÕES
// ==============================

const categoriasNotas = {

    "QUEM?": [
        "Prefeito Green",
        "Cel. Mostarda",
        "Chefe White",
        "Sra. Pavão",
        "Prof. Ameixa",
        "Srta. Escarlate"
    ],

    "O QUÊ?": [
        "Castiçal",
        "Faca",
        "Cano",
        "Revólver",
        "Corda",
        "Chave Inglesa"
    ],

    "ONDE?": [
        "Salão de Festas",
        "Salão de Jogos",
        "Sala de Música",
        "Sala de Jantar",
        "Hall",
        "Cozinha",
        "Biblioteca",
        "Sala",
        "Escritório"
    ]

};


// Estados das marcações
// 0 = vazio
// 1 = X
// 2 = Correto
// 3 = ?

const estados = ["", "X", "✔", "?"];

function criarBlocoNotas() {

    const cabecalho = document.getElementById("cabecalhoNotas");
    const corpo = document.getElementById("corpoNotas");

    cabecalho.innerHTML = "";
    corpo.innerHTML = "";

    // CABEÇALHO

    const linhaCabecalho = document.createElement("tr");

    const titulo = document.createElement("th");
    titulo.textContent = "INVESTIGAÇÃO";

    linhaCabecalho.appendChild(titulo);

    for (let i = 1; i <= 6; i++) {

        const th = document.createElement("th");

        const input = document.createElement("input");

        input.type = "text";
        input.placeholder = `Jogador ${i}`;
        input.setAttribute("aria-label", `Nome do jogador ${i}`);

        th.appendChild(input);
        linhaCabecalho.appendChild(th);

    }

    cabecalho.appendChild(linhaCabecalho);


    // LINHAS DAS CATEGORIAS

    Object.entries(categoriasNotas).forEach(
        ([categoria, itens]) => {

            const linhaCategoria = document.createElement("tr");

            const tituloCategoria = document.createElement("th");

            tituloCategoria.colSpan = 7;
            tituloCategoria.textContent = categoria;

            linhaCategoria.appendChild(tituloCategoria);
            corpo.appendChild(linhaCategoria);


            itens.forEach(item => {

                const linha = document.createElement("tr");

                const nome = document.createElement("td");
                nome.textContent = item;

                linha.appendChild(nome);


                // SEIS COLUNAS PARA OS JOGADORES

                for (let jogador = 1; jogador <= 6; jogador++) {

                    const celula = document.createElement("td");

                    const botao = document.createElement("button");

                    botao.className = "marcacao";
                    botao.textContent = "";

                    let estadoAtual = 0;

                    botao.onclick = () => {

                        estadoAtual = (estadoAtual + 1) % 4;

                        botao.textContent = estados[estadoAtual];

                        botao.classList.remove(
                            "correto",
                            "interrogacao"
                        );

                        if (estadoAtual === 2) {
                            botao.classList.add("correto");
                        }

                        if (estadoAtual === 3) {
                            botao.classList.add("interrogacao");
                        }

                    };

                    celula.appendChild(botao);
                    linha.appendChild(celula);

                }

                corpo.appendChild(linha);

            });

        }
    );

}


// ==============================
// CRIAR PARTIDA
// ==============================

document.getElementById("criarPartida").onclick = () => {

    mostrarTela("configuracao");

};



 // ==============================
 // CONFIGURAR JOGADORES
 // ==============================

document.getElementById("confirmarConfiguracao").onclick = async () => {

    const nome = document.getElementById("nomeJogador").value.trim();

    if (!nome) {
        alert("Digite seu nome antes de criar a partida.");
        mostrarTela("inicio");
        return;
    }

    quantidadeJogadores = Number(
        document.getElementById("quantidadeJogadores").value
    );

    const botao = document.getElementById("confirmarConfiguracao");

    botao.disabled = true;
    botao.textContent = "Criando sala...";

    try {

        const resultado = await chamarFuncaoSala({
            action: "criar",
            name: nome,
            maxPlayers: quantidadeJogadores
        });

        salaAtual = resultado.room;
        nomeJogadorAtual = nome;
        souAnfitriao = true;

        iniciarAtualizacaoJogadores();

        document.getElementById("codigoSala").textContent =
            resultado.code;

        const lista = document.getElementById("listaJogadores");

        lista.innerHTML = "";

        const jogador = document.createElement("div");
        jogador.className = "jogador";
        jogador.textContent = `${nome} - Anfitrião`;

        lista.appendChild(jogador);

        document.getElementById("contadorJogadores").textContent =
            `1 de ${quantidadeJogadores} jogadores`;

        mostrarTela("sala");

        console.log("Sala criada com sucesso!");
        console.log("Código:", resultado.code);
        console.log("Sala:", salaAtual);

    } catch (erro) {

        console.error("Erro ao criar sala:", erro);
        alert(erro.message || "Não foi possível criar a sala.");

    } finally {

        botao.disabled = false;
        botao.textContent = "Continuar";

    }

};



// ==============================
// INICIAR PARTIDA
// ==============================

document.getElementById("iniciarPartida").onclick = async () => {
    console.log("BOTÃO INICIAR CLICADO");

    try {
        if (!salaAtual?.id) {
            throw new Error("Nenhuma sala ativa foi encontrada.");
        }

        const resultado = await chamarFuncaoSala({
            action: "iniciar",
            roomId: salaAtual.id
        });

        console.log("Resultado ao iniciar:", resultado);

        if (!resultado || !resultado.success) {
            throw new Error(
                resultado?.error || "Não foi possível iniciar a partida."
            );
        }

        minhasCartas = resultado.cards.map(carta => ({
            nome: carta.name,
            categoria: carta.category,
            imagem: carta.image
        }));

        criarBlocoNotas();
        exibirMinhasCartas();
        mostrarTela("jogo");

    } catch (erro) {
        console.error("Erro ao iniciar partida:", erro);
        alert(erro.message || "Erro ao iniciar a partida.");
    }
};

document.getElementById("encerrarPartida").onclick = async () => {

    if (!souAnfitriao) {
        alert("Somente o anfitrião pode encerrar a partida.");
        return;
    }

    const confirmar = confirm(
        "Tem certeza? A partida será encerrada para todos os jogadores."
    );

    if (!confirmar) return;

    const resultado = await chamarFuncaoSala({
        action: "encerrar",
        roomId: salaAtual.id
    });

    if (!resultado || !resultado.success) {
        alert(resultado?.error || "Não foi possível encerrar a partida.");
        return;
    }

    if (atualizarJogadoresTimer) {
        clearInterval(atualizarJogadoresTimer);
        atualizarJogadoresTimer = null;
    }

    salaAtual = null;
    jogadores = [];
    minhasCartas = [];
    cartasReservadas = [];
    consultaRealizada = false;

    mostrarTela("inicio");

    alert("Partida encerrada para todos!");
};

document.getElementById("entrarSala").onclick = async () => {
    const nome = document.getElementById("nomeJogador").value.trim();
    const codigo = document.getElementById("codigoEntrada").value.trim().toUpperCase();

    if (!nome) {
        alert("Digite seu nome!");
        return;
    }

    if (!codigo) {
        alert("Digite o código da sala!");
        return;
    }

    try {
        const resultado = await chamarFuncaoSala({
            action: "entrar",
            name: nome,
            code: codigo
        });

        salaAtual = resultado.room;
        nomeJogadorAtual = nome;
        const usuario = await jogadorConectado;

        souAnfitriao = salaAtual.host_id === usuario.id;

        quantidadeJogadores =
            salaAtual.max_players || quantidadeJogadores;

        document.getElementById("codigoSala").textContent =
            resultado.code || salaAtual.code || codigo;

        renderizarListaJogadores(resultado.players || []);

        iniciarAtualizacaoJogadores();

        mostrarTela("sala");

    } catch (erro) {
        console.error("Erro ao entrar na sala:", erro);
        alert(erro.message || "Não foi possível entrar na sala.");
    }
};


document.getElementById("sairSala").onclick = async () => {
    try {
        const resultado = await chamarFuncaoSala({
            action: "sair",
            roomId: salaAtual?.id || ""
        });

        if (atualizarJogadoresTimer) {
            clearInterval(atualizarJogadoresTimer);
            atualizarJogadoresTimer = null;
        }

        salaAtual = null;
        nomeJogadorAtual = "";
        souAnfitriao = false;

        mostrarTela("inicio");

        alert(resultado.message || "Você saiu da sala.");

    } catch (erro) {
        console.error("Erro ao sair da sala:", erro);
        alert(erro.message || "Não foi possível sair da sala.");
    }
};




// ==============================
// VOLTAR ENTRE TELAS
// ==============================

document.querySelectorAll("[data-voltar]").forEach(botao => {

    botao.onclick = () => {

        mostrarTela(botao.dataset.voltar);

    };

});


// ==============================
// ALTERNAR CARTAS E NOTAS
// ==============================

document.getElementById("abaCartas").onclick = () => {

    document.getElementById("conteudoCartas")
        .classList.remove("escondido");

    document.getElementById("conteudoNotas")
        .classList.add("escondido");

    document.getElementById("abaCartas")
        .classList.add("ativa");

    document.getElementById("abaNotas")
        .classList.remove("ativa");

};


document.getElementById("abaNotas").onclick = () => {

    document.getElementById("conteudoCartas")
        .classList.add("escondido");

    document.getElementById("conteudoNotas")
        .classList.remove("escondido");

    document.getElementById("abaNotas")
        .classList.add("ativa");

    document.getElementById("abaCartas")
        .classList.remove("ativa");

};


// ==============================
// PALPITE FINAL
// ==============================

document.getElementById("consultarReservadas").onclick = async () => {

    if (consultaRealizada) return;

    const confirmar = confirm(
        "Deseja dar seu palpite final? " +
        "Essa ação só poderá ser realizada uma vez."
    );

    if (!confirmar) return;

    try {
        const resultado = await chamarFuncaoSala({
            action: "consultar_reservadas",
            roomId: salaAtual.id
        });

        console.log("CARTAS DO PALPITE RECEBIDAS:", resultado);

        if (!resultado.success) {
            throw new Error(
                resultado.error || "Não foi possível consultar as cartas."
            );
        }

        cartasReservadas = resultado.cards.map(carta => ({
            nome: carta.name,
            categoria: carta.category,
            imagem: carta.image
        }));

        consultaRealizada = true;

        exibirCartas(
            cartasReservadas,
            document.getElementById("cartasReservadas")
        );

        document.getElementById("reservadas")
            .classList.remove("escondido");

        const botao = document.getElementById("consultarReservadas");

        botao.disabled = true;
        botao.textContent = "Palpite final já realizado";
        botao.style.opacity = "0.5";

    } catch (erro) {
        console.error("Erro ao consultar palpite final:", erro);
        alert(erro.message || "Erro ao consultar as cartas.");
    }
};


// ==============================
// OCULTAR CARTAS RESERVADAS
// ==============================

document.getElementById("ocultarReservadas").onclick = () => {

    document.getElementById("reservadas")
        .classList.add("escondido");

};
