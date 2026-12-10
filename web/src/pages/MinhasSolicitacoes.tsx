import { useInterface, regiaoInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { TransicaoConteudo, NumeroModerno } from "../components/InteracaoModerna";
import { CabecalhoModerno, CartaoRegistro, IconeModerno } from "../components/AcabamentoModerno";
import { toast } from "../lib/toasts";
import { CampoData } from "../components/CampoData";
import classes from "../styles/Trabalho.module.css";
import { FiltrosTrabalho } from "../components/FiltrosTrabalho";
import { correspondeBusca } from "../lib/buscaRegistros";
import { EstadoLista } from "../components/EstadoLista";
import { ordenarRegistros, type OrdemRegistros } from "../lib/ordenacaoRegistros";
import estrutura from "../styles/Estrutura.module.css";
import { Carregamento } from "../components/Carregamento";
import { formatarPrazo, type Moeda } from "../lib/comercial";
import { DetalhesSolicitacao } from "../components/DetalhesSolicitacao";
import { statusSolicitacao } from "../lib/solicitacoes";
import type { SolicitacaoDetalhada } from "../lib/solicitacoes";

import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { comStatus, filtroStatus, statusSolicitacoes } from "../lib/navegacaoContextual";
import { Alert, Badge, Button, Group, Modal, Select, Stack, Text, Textarea, TextInput, Title } from "@mantine/core";

type Solicitacao = SolicitacaoDetalhada;

export function MinhasSolicitacoes() {
    const ui = useInterface();

    const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([]);
    const [params, setParams] = useSearchParams();
    const status = filtroStatus(params, statusSolicitacoes);
    const alvoNotificacao = params.get("solicitacao");
    const eventoNotificacao = params.get("notificacao");
    const [busca, setBusca] = useState("");
    const [ordem, setOrdem] = useState<OrdemRegistros>("padrao");
    const solicitacoesVisiveis = ordenarRegistros(solicitacoes.filter(s => alvoNotificacao ? s.id === alvoNotificacao : (status === "todos" || s.status === status) && correspondeBusca(busca, s.titulo, s.descricao, s.clienteNome)), ordem);
    const filtrosAtivos = !!busca.trim() || status !== "todos" || ordem !== "padrao";
    function limparFiltros() {
        setBusca(""); setOrdem("padrao");
        setParams(comStatus(params, "todos"));
    }
    function limparAtalho() {
        const proximo = new URLSearchParams(params);
        proximo.delete("solicitacao");
        proximo.delete("notificacao");
        setParams(proximo);
    }
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);

    const [modalAberto, setModalAberto] = useState(false);
    const [detalhesId, setDetalhesId] = useState<string | null>(null);
    const navigate = useNavigate();
    const detalhes = solicitacoes.find(s => s.id === detalhesId);
    const [titulo, setTitulo] = useState("");
    const [descricao, setDescricao] = useState("");
    const [orcamentoEsperado, setOrcamentoEsperado] = useState("");
    const [moedaPreferencial, setMoedaPreferencial] = useState<Moeda | null>(null);
    const moeda = moedaPreferencial;
    const [erroEnvio, setErroEnvio] = useState<string | null>(null);
    useEffect(()=>{
        if(!modalAberto)return;
        const controller=new AbortController();
        void apiFetch("/api/me/moeda-preferencial",{signal:controller.signal}).then(async r=>{
            if(!r.ok)throw new Error();
            const d=await r.json();
            if(!d.confirmada)throw new Error();
            if(d.moedaPreferencial!=="BRL"&&d.moedaPreferencial!=="USD")throw new Error();
            if(!controller.signal.aborted && (d.moedaPreferencial==="BRL"||d.moedaPreferencial==="USD"))setMoedaPreferencial(d.moedaPreferencial);
        }).catch(()=>{if(!controller.signal.aborted)setErroEnvio("Confirme a moeda do perfil ou reabra a solicitação se ela mudou.");});
        return ()=>controller.abort();
    },[modalAberto]);
    const [prazoEsperado, setPrazoEsperado] = useState("");

    const [enviando, setEnviando] = useState(false);

    useEffect(() => {
        const controller = new AbortController();

        async function carregarSolicitacoes() {
            try {
                const resposta = await apiFetch("/api/me/solicitacoes", {signal: controller.signal});
                const dados = await resposta.json();

                if (!resposta.ok) throw new Error(dados.erro ?? "Erro ao carregar solicitações.");

                if (!controller.signal.aborted) setSolicitacoes(dados);

            } catch (erroRecebido) {
                if (!controller.signal.aborted) setErro(erroRecebido instanceof Error ? erroRecebido.message : "Falha ao carregar solicitações.");
            } finally {
                if (!controller.signal.aborted) setCarregando(false);
            }
        }

        void carregarSolicitacoes();
        return () => controller.abort();
    }, [eventoNotificacao]);

    function fecharModal() {
        if (enviando) return;

        setModalAberto(false);
        setTitulo("");
        setDescricao(""); setOrcamentoEsperado(""); setPrazoEsperado("");
        setErroEnvio(null);
    }

    async function criarSolicitacao() {
        if (enviando || !moeda) return;

        if (!titulo.trim() || !descricao.trim()) {
            setErroEnvio("Preencha o título e a descrição.");
            return;
        }

        setEnviando(true);
        setErroEnvio(null);

        try {
            const resposta = await apiFetch("/api/me/solicitacoes", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({titulo, descricao, orcamentoEsperado, prazoEsperado, moeda}),
            });

            const dados = await resposta.json();

            if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível criar a solicitação.");

            setSolicitacoes((anteriores) => [dados, ...anteriores]);
            toast.mostrar("sucesso", {titulo:"Solicitação enviada", mensagem:"Você pode acompanhar a resposta no portal."});
            setModalAberto(false);
            setTitulo("");
            setDescricao(""); setOrcamentoEsperado(""); setPrazoEsperado("");
            setErroEnvio(null);
            setBusca(""); setOrdem("padrao");
            const proximo = comStatus(params, "todos");
            proximo.delete("solicitacao");
            proximo.delete("notificacao");
            setParams(proximo);

        } catch (erroRecebido) {
            setErroEnvio(erroRecebido instanceof Error ? erroRecebido.message : "Falha ao enviar solicitação.");
        } finally {
            setEnviando(false);
        }
    }

    return (
        <Stack gap="md" className={classes.pagina}>

            <CabecalhoModerno titulo={ui("Minhas solicitações")} descricao={ui("Acompanhe os pedidos enviados.")} secao={ui("Área de trabalho")} icone="solicitacoes" classeTitulo={estrutura.heading} acoes={<Button size="xs" disabled={carregando || !!erro} onClick={() => {setMoedaPreferencial(null);setErroEnvio(null);setModalAberto(true);}}>{ui("+ Nova solicitação")}</Button>} original={<Group justify="space-between"><Title order={1} className={estrutura.heading}>{ui("Minhas solicitações")}</Title><Button size="xs" disabled={carregando || !!erro} onClick={() => {setMoedaPreferencial(null);setErroEnvio(null);setModalAberto(true);}}>{ui("+ Nova solicitação")}</Button></Group>}/>

            <Text size="sm" c="dimmed">{ui("Envie novas solicitações e acompanhe suas respostas.")}</Text>

            {detalhes && <DetalhesSolicitacao key={detalhes.id} solicitacao={detalhes} onClose={() => setDetalhesId(null)} acoes={detalhes.projetoId && <Button size="xs" variant="light" onClick={() => navigate(`/portal/projetos?projeto=${detalhes.projetoId}`)}>{ui("Ver projeto")}</Button>}/>}
            <Modal opened={modalAberto} onClose={fecharModal} title={ui("Nova solicitação")} centered closeOnEscape={!enviando} closeOnClickOutside={!enviando} withCloseButton={!enviando}>
                <Stack gap="md">
                    <TextInput label={ui("Título")} placeholder={ui("Sobre o que é sua solicitação?")} value={titulo} onChange={(evento) => setTitulo(evento.currentTarget.value)} maxLength={150} disabled={enviando} required/>
                    <Textarea label={ui("Descrição")} placeholder={ui("Descreva o que você precisa...")} value={descricao} onChange={(evento) => setDescricao(evento.currentTarget.value)} minRows={5} maxLength={5000} disabled={enviando} required/>

                    <Text size="sm" c="dimmed">{ui("Moeda do orçamento")}: <strong>{moeda??"—"}</strong> · {ui("Definida em Minha conta")}</Text>
                    <div className="funilador-campos-alinhados">
                    <TextInput label={`${ui("Orçamento esperado")} (${moeda??"—"})`} aria-label={`${ui("Orçamento esperado")} (${moeda??"—"})`} leftSection={<span className="funilador-moeda" aria-hidden="true">{moeda==="USD"?"US$":moeda==="BRL"?"R$":"—"}</span>} leftSectionWidth={44} leftSectionPointerEvents="none" placeholder={ui("Ex.: 1500,00")} inputMode="decimal" value={orcamentoEsperado} onChange={evento => setOrcamentoEsperado(evento.currentTarget.value)} maxLength={13} disabled={enviando||!moeda}/>
                    <CampoData label={ui("Prazo esperado")} value={prazoEsperado} onChange={setPrazoEsperado} disabled={enviando}/>
                    </div>

                    {erroEnvio && <Alert color="red">{ui(erroEnvio ?? "")}</Alert>}

                    <Button loading={enviando} disabled={!moeda} onClick={() => void criarSolicitacao()}>{ui("Enviar solicitação")}</Button>
                </Stack>
            </Modal>

            <FiltrosTrabalho ordem={ordem} onOrdem={setOrdem} onLimpar={limparFiltros} filtrosAtivos={filtrosAtivos} busca={busca} onBusca={setBusca} total={solicitacoes.length} visiveis={solicitacoesVisiveis.length} carregando={carregando || !!erro} foco={!!alvoNotificacao}>
            <Select label="Status" value={status} allowDeselect={false} data={[{value: "todos", label: ui("Todos os status")}, ...statusSolicitacoes.map(o=>({...o,label:ui(o.label)}))]} onChange={valor => {const proximo = comStatus(params, valor); proximo.delete("solicitacao"); proximo.delete("notificacao"); setParams(proximo);}}/>
            </FiltrosTrabalho>
            {alvoNotificacao && <Group gap="xs"><Text size="sm" c="dimmed">{ui("Exibindo registro da notificação.")}</Text><Button size="compact-xs" variant="subtle" onClick={limparAtalho}>{ui("Mostrar todos")}</Button></Group>}
            {carregando && <Carregamento/>}
            {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}
            {!carregando && !erro && solicitacoesVisiveis.length === 0 && <EstadoLista titulo={filtrosAtivos ? ui("Nenhum resultado") : ui("Nenhuma solicitação encontrada")} descricao={filtrosAtivos ? ui("Tente ajustar a pesquisa ou os filtros.") : ui("Não há solicitações nesta seleção.")} acao={!alvoNotificacao && filtrosAtivos ? "Limpar filtros" : undefined} onAcao={limparFiltros}/>}

            {!carregando && !erro && solicitacoesVisiveis.length > 0 && <TransicaoConteudo identidade={solicitacoesVisiveis.map(s=>s.id).join("|")} className={`${classes.grade} funilador-lista-registros`}>
                {solicitacoesVisiveis.map(solicitacao=><CartaoRegistro key={solicitacao.id} className={classes.card} tipo="solicitacoes" estado={solicitacao.status}>
                    <div className={classes.cardTopo}><IconeModerno nome="solicitacoes" tamanho={22}/>
                        <Stack gap={4} className={classes.minimo}>
                            <Text fw={650} className={`${classes.quebra} funilador-registro-titulo`}>{solicitacao.titulo}</Text>
                            
                        </Stack>
                        <Badge variant="light" color={statusSolicitacao[solicitacao.status].color}>{ui(statusSolicitacao[solicitacao.status].label)}</Badge>
                    </div>
                    <Text size="sm" c="dimmed" lineClamp={2} className={`${classes.quebra} funilador-registro-descricao`}>{solicitacao.descricao}</Text>
                    <div className={classes.dados}><div><Text size="xs" c="dimmed">{ui("Orçamento esperado")}</Text><Text size="sm" fw={500}>{<NumeroModerno valor={solicitacao.orcamentoEsperado} moeda codigoMoeda={solicitacao.moeda??"BRL"}/>}</Text></div><div><Text size="xs" c="dimmed">{ui("Prazo esperado")}</Text><Text size="sm" fw={500}>{formatarPrazo(solicitacao.prazoEsperado)}</Text></div></div>
                    <Text size="xs" c="dimmed"><IconeModerno nome="calendario" tamanho={14}/>{ui("Enviada em")}{" "}{new Date(solicitacao.criadaEm).toLocaleDateString(regiaoInterface())}</Text>
                    <div className={classes.cardAcoes}><Button className="funilador-abrir-cartao funilador-acao-compacta" aria-label={`Ver detalhes de ${solicitacao.titulo}`} size="xs" variant="subtle" onClick={()=>setDetalhesId(solicitacao.id)}><span>{ui("Ver detalhes")}</span> <IconeModerno nome="abrir" tamanho={15}/></Button>{solicitacao.projetoId && <Button size="xs" variant="light" onClick={()=>navigate(`/portal/projetos?projeto=${solicitacao.projetoId}`)}>{ui("Ver projeto")}{" "}<IconeModerno nome="abrir" tamanho={15}/></Button>}</div>
                </CartaoRegistro>)}
            </TransicaoConteudo>}

        </Stack>
    );
}
