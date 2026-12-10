import { tituloNotificacao, resumoNotificacao } from "../i18n/notificacoes";
import { useInterface, textoInterface, regiaoInterface } from "../i18n/interface";
import { LinhaDeslizante } from "./expressivo/LinhaDeslizante";
import { apiFetch } from "../lib/api-fetch";
import { detectarNovidades, detectarUrgencias, type ReferenciaAvisos } from "../lib/avisosRecebidos";
import { toast } from "../lib/toasts";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { TransicaoConteudo } from "./InteracaoModerna";
import chat from "../styles/Chat.module.css";
import visual from "../styles/Notificacoes.module.css";
import { Carregamento } from "./Carregamento";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconBell, IconMessageCircle, IconMessages, IconClipboardList, IconFolder, IconRestore, IconWallet, IconClock, IconAlertTriangle, IconCircleCheck, IconChecks, IconTrash, IconRefresh, IconChevronRight } from "@tabler/icons-react";
import { ActionIcon, Alert, Badge, Box, Button, Group, Indicator, Modal, Popover, ScrollArea, SegmentedControl, Stack, Text, UnstyledButton } from "@mantine/core";
import classes from "../styles/Estrutura.module.css";
import { useMediaQuery } from "@mantine/hooks";
import { EVENTO_LEITURA } from "../hooks/useMensagensNaoLidas";
import { useNavigate } from "react-router";
import { useAtualizacaoPeriodica } from "../hooks/useAtualizacaoPeriodica";
import { caminhoPendencia } from "../lib/selecionarPendencias";
import { caminhoPagamento } from "../lib/pendenciasProjeto";
import { totaisPendencia } from "../lib/totaisPendencias";
import { formatarValor } from "../lib/comercial";
import { useAparencia, useMovimentoReduzido, useExpressivo } from "../lib/contextoAparencia";

function EntradaNotificacao({animar,children}:{animar:boolean;children:ReactNode}) {
    if(!animar)return <>{children}</>;
    return <motion.div className="ex-notificacao-entrada" initial={{opacity:.55,x:8}} whileInView={{opacity:1,x:0}} viewport={{once:true,amount:.15}} transition={{duration:.35,ease:[.22,1,.36,1]}}>{children}</motion.div>;
}

type Notificacao = {
    id: string;
    tipo: "mensagem" | "solicitacao" | "projeto" | "conversa" | "reabertura";
    referenciaId: string;
    titulo: string;
    resumo: string;
    criadaEm: string;
    quantidade: number;
    prioridade: "importante" | "normal";
    marcoId: string | null;
};
type Resumo = {total: number; totalGrupos: number; itens: Notificacao[]};

const desenhos = {
    mensagem: "M20 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 14-4z",
    conversa: "M20 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 14-4z M9 11h6",
    solicitacao: "M6 3h9l3 3v15H6z M9 10h6 M9 14h6 M9 18h4",
    projeto: "M3 6h7l2 2h9v12H3z",
    reabertura: "M4 11a8 8 0 1 1 2 6 M4 5v6h6",
    pagamento: "M3 6h18v13H3z M16 11h5v4h-5z",
    prazo: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2",
    alerta: "M12 3 2 20h20L12 3z M12 9v4 M12 16v.1",
    pronto: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8 12l3 3 5-6",
    sino: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
} as const;

const iconesModernos = {mensagem:IconMessageCircle, conversa:IconMessages, solicitacao:IconClipboardList, projeto:IconFolder, reabertura:IconRestore, pagamento:IconWallet, prazo:IconClock, alerta:IconAlertTriangle, pronto:IconCircleCheck, sino:IconBell};
function IconeNotificacao({tipo, tamanho = 18, moderno=false}: {tipo: keyof typeof desenhos; tamanho?: number; moderno?:boolean}) {
    if (moderno) {const Icone=iconesModernos[tipo]; return <Icone size={tamanho} stroke={1.8} aria-hidden="true"/>;}
    return <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={desenhos[tipo]}/></svg>;
}

function iconePendencia(categoria: string): keyof typeof desenhos {
    if (categoria.startsWith("pagamento")) return "pagamento";
    if (categoria.startsWith("entrega")) return "prazo";
    if (categoria === "aguardando_resposta") return "conversa";
    if (categoria === "proposta_pendente") return "solicitacao";
    if (categoria === "validacao_pendente") return "pronto";
    if (categoria === "reabertura_pendente") return "reabertura";
    return "alerta";
}
const rotulos = {mensagem: "Mensagem", solicitacao: "Solicitação", projeto: "Projeto", conversa: "Conversa", reabertura: "Reabertura"};

type Pendencia = {categoria: string; titulo: string; subtitulo: string; projetoId: string | null; marcoId: string | null; conversaId: string | null; total: number; totalValor: string | null; totalBRL?: string | null; totalUSD?: string | null};
const alertas = [
    {id:"pagamento_atrasado",nome:"Pagamentos atrasados",urgente:true},
    {id:"entrega_atrasada",nome:"Entregas atrasadas",urgente:true},
    {id:"pagamento_pendente",nome:"Pagamentos necessários",urgente:false},
    {id:"entrega_proxima",nome:"Entregas próximas",urgente:false},
    {id:"aguardando_resposta",nome:"Clientes aguardando resposta",urgente:false},
    {id:"proposta_pendente",nome:"Propostas pendentes",urgente:false},
    {id:"validacao_pendente",nome:"Entregas para validar",urgente:false},
    {id:"reabertura_pendente",nome:"Reaberturas pendentes",urgente:false},
];

export function CentralNotificacoes({lado}: {lado: "admin" | "cliente"}) {
    const ui = useInterface();
    const navigate = useNavigate();
    const {aparencia} = useAparencia();
    const expressivo = useExpressivo();
    const reduzirMovimento = useMovimentoReduzido();
    const minimalista = aparencia.estilo === "minimalista";
    const mobile = useMediaQuery("(max-width: 47.99em)", false, {getInitialValueInEffect:false});
    const modernoDesktop = (aparencia.estilo === "moderno" || expressivo);
    const infinito = mobile && modernoDesktop;
    const sentinela = useRef<HTMLDivElement>(null);
    const ultimoPedido = useRef(-1);
    const prefixo = lado === "admin" ? "/api/notificacoes" : "/api/me/notificacoes";
    const [aberta, setAberta] = useState(false);
    const [pagina, setPagina] = useState(0);
    const [secaoRapida,setSecaoRapida] = useState("todas");
    const [resumo, setResumo] = useState<(Resumo & {pagina: number}) | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [ocupada, setOcupada] = useState(false);
    const [pendencias, setPendencias] = useState<Pendencia[]>([]);
    const [erroPendencias, setErroPendencias] = useState(false);
    const [consultandoPendencias,setConsultandoPendencias] = useState(false);
    const [consultandoEventos,setConsultandoEventos] = useState(false);
    const [confirmarLimpeza, setConfirmarLimpeza] = useState(false);
    const referenciaEventos = useRef<ReferenciaAvisos|null>(null);
    const referenciaUrgencias = useRef<ReadonlySet<string>|null>(null);
    const abrirAvisos = useCallback((secao: "eventos"|"pendencias")=>{
        ultimoPedido.current=-1;
        setPagina(0);
        setSecaoRapida(secao);
        setConfirmarLimpeza(false);
        setAberta(true);
    },[]);

    const carregarPendencias = useCallback(async (signal: AbortSignal) => {
        setConsultandoPendencias(true);
        try {
            const resposta = await apiFetch(lado === "admin" ? "/api/dashboard/pendencias" : "/api/me/dashboard/pendencias", {signal,cache:"no-store"});
            if (!resposta.ok) {
                if (!signal.aborted && [401,403].includes(resposta.status)) {setPendencias([]); referenciaUrgencias.current=null;}
                throw new Error("Falha ao carregar pendências");
            }
            const dados: Pendencia[] = await resposta.json();
            if (!Array.isArray(dados)) throw new Error("Resposta de pendências inválida");
            if (!signal.aborted) {
                const {referencia,novos}=detectarUrgencias(referenciaUrgencias.current,dados);
                referenciaUrgencias.current=referencia;
                setPendencias(dados); setErroPendencias(false);
                if(novos.length) toast.mostrar("aviso",{cor:"red",titulo:"Atenção imediata",duracao:12000,mensagem:<Stack gap={4}><Text size="sm">{novos.length===1 ? `${novos[0].titulo} · ${textoInterface(novos[0].categoria==="pagamento_atrasado" ? "Pagamento atrasado" : "Entrega atrasada")}` : `${novos.length} ${textoInterface("pendências urgentes identificadas.")}`}</Text><Button color="red" variant="light" size="compact-sm" onClick={()=>abrirAvisos("pendencias")}>{textoInterface("Ver pendências")}</Button></Stack>});
            }
        } catch {if (!signal.aborted) setErroPendencias(true);} finally {if (!signal.aborted) setConsultandoPendencias(false);}
    },[lado,abrirAvisos]);
    const atualizarPendencias = useAtualizacaoPeriodica(carregarPendencias,30000);
    const revisao = useRef(0);
    const bloqueio = useRef(false);

    const carregar = useCallback(async (signal: AbortSignal) => {
        const versao = revisao.current;
        setConsultandoEventos(true);
        try {
            async function buscar(p: number): Promise<Resumo> {
                const resposta = await apiFetch(`${prefixo}?pagina=${p}`, {signal, cache: "no-store"});
                const dados = await resposta.json();
                if (!resposta.ok) {
                    if (!signal.aborted && versao === revisao.current && [401,403].includes(resposta.status)) {setResumo(null); referenciaEventos.current=null;}
                    throw new Error(dados.erro ?? "Não foi possível consultar notificações.");
                }
                if (!Array.isArray(dados.itens)) throw new Error("Resposta de notificações inválida.");
                return dados;
            }
            const dados = await buscar(infinito ? 0 : pagina);
            if (signal.aborted || versao !== revisao.current) return;
            // Mesmo consultando uma página antiga, observe as notificações mais recentes.
            const recentes = infinito || pagina===0 ? dados : await buscar(0);
            if (signal.aborted || versao !== revisao.current) return;
            const {referencia,novos}=detectarNovidades(referenciaEventos.current,recentes.itens);
            referenciaEventos.current=referencia;
            if(novos.length) {
                const importante=novos.some(n=>n.prioridade==="importante");
                const titulo=novos.length===1 ? (novos[0].tipo==="mensagem"?"Nova mensagem":"Nova notificação") : "Novas notificações";
                toast.mostrar(importante?"aviso":"info",{titulo,duracao:importante?10000:7000,mensagem:<Stack gap={4}><Text size="sm">{novos.length===1?tituloNotificacao(novos[0], textoInterface):`${novos.length} ${textoInterface("grupos com novidades.")}`}</Text><Button size="compact-sm" variant="light" onClick={()=>abrirAvisos("eventos")}>{textoInterface("Ver notificações")}</Button></Stack>});
            }
            if (infinito) {
                // A API ordena por prioridade e data; releia as páginas já abertas para
                // não misturar offsets antigos com uma nova ordenação após uma leitura.
                const itens = new Map(dados.itens.map(n => [n.id,n]));
                const limite = Math.min(pagina, Math.max(0,Math.ceil(dados.totalGrupos/20)-1));
                for (let p=1;p<=limite;p++) {
                    const lote = await buscar(p);
                    if (signal.aborted || versao !== revisao.current) return;
                    for (const n of lote.itens) itens.set(n.id,n);
                }
                setResumo({...dados,itens:Array.from(itens.values()),pagina});
            } else setResumo({...dados,pagina});
            setErro(null);
        } catch (e) {
            if (!signal.aborted && versao === revisao.current) setErro(e instanceof Error ? e.message : "Falha ao consultar notificações.");
        } finally {if (!signal.aborted) setConsultandoEventos(false);}
    }, [prefixo, pagina, infinito, abrirAvisos]);
    const atualizar = useAtualizacaoPeriodica(carregar, 15000);
    useEffect(() => {
        window.addEventListener(EVENTO_LEITURA, atualizar);
        return () => window.removeEventListener(EVENTO_LEITURA, atualizar);
    }, [atualizar]);

    function alterarAbertura(valor: boolean) {
        setAberta(valor);
        setConfirmarLimpeza(false);
        if (!valor && infinito) {ultimoPedido.current = -1; if (pagina !== 0) setPagina(0);}
        if (valor) {
            ultimoPedido.current = -1;
            atualizarPendencias();
            if (pagina !== 0) setPagina(0);
            else atualizar();
        }
    }

    async function limpar() {
        if (bloqueio.current) return;
        bloqueio.current = true;
        setOcupada(true);
        setErro(null);
        revisao.current++;
        try {
            const resposta = await apiFetch(prefixo, {method: "DELETE"});
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível limpar as notificações.");
            revisao.current++;
            setConfirmarLimpeza(false);
            //limpar resumo antigo
            ultimoPedido.current = -1;
            setResumo({total: 0, totalGrupos: 0, itens: [], pagina: 0});
            if (pagina !== 0) setPagina(0);
            else atualizar();
        } catch (e) {
            setErro(e instanceof Error ? e.message : "Falha ao limpar notificações.");
        } finally {
            bloqueio.current = false;
            setOcupada(false);
        }
    }

    async function dispensar(notificacao: Notificacao) {
        if (bloqueio.current) return;
        bloqueio.current=true; setOcupada(true); setErro(null); revisao.current++;
        try {
            const resposta=await apiFetch(`${prefixo}/${encodeURIComponent(notificacao.id)}`,{method:"DELETE"});
            if(!resposta.ok) throw new Error("Não foi possível dispensar a notificação.");
            revisao.current++;
            ultimoPedido.current=-1;
            if (!infinito && pagina>0 && resumo?.itens.length===1) setPagina(p=>p-1);
            else atualizar();
        } catch(e) {setErro(e instanceof Error?e.message:"Falha ao dispensar notificação.");}
        finally {bloqueio.current=false;setOcupada(false);}
    }

    async function marcar(notificacao?: Notificacao) {
        if (bloqueio.current) return;
        bloqueio.current = true;
        setOcupada(true);
        setErro(null);
        revisao.current++;
        try {
            const resposta = await apiFetch(`${prefixo}/leituras`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(notificacao ? {id: notificacao.id} : {todas: true})});
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível registrar a leitura.");
            revisao.current++;
            atualizar();
            if (notificacao) {
                const raiz = lado === "admin" ? "" : "/portal";
                const params = new URLSearchParams({notificacao: notificacao.id});
                if (["mensagem", "conversa", "reabertura"].includes(notificacao.tipo)) {
                    params.set("conversa", notificacao.referenciaId);
                    navigate(`${raiz}/mensagens?${params}`);
                } else if (notificacao.tipo === "solicitacao") {
                    params.set("solicitacao", notificacao.referenciaId);
                    navigate(`${raiz}/solicitacoes?${params}`);
                } else if (lado === "admin") {
                    navigate(`/projetos/${notificacao.referenciaId}`);
                } else if (["Lembrete de pagamento","Marco aguardando pagamento"].includes(notificacao.titulo)) {
                    navigate(`${caminhoPagamento(notificacao.referenciaId,notificacao.marcoId)}&notificacao=${encodeURIComponent(notificacao.id)}`);
                } else {
                    params.set("projeto", notificacao.referenciaId);
                    if (notificacao.titulo === "Marco aguardando validação") {params.set("validar","1"); if (notificacao.marcoId) params.set("marco",notificacao.marcoId); }
                    navigate(`/portal/projetos?${params}`);
                }
                alterarAbertura(false);
            }
        } catch (e) {
            setErro(e instanceof Error ? e.message : "Falha ao registrar leitura.");
        } finally {
            bloqueio.current = false;
            setOcupada(false);
        }
    }

    //alertas permanecem enquanto a pendência existir
    const categoriasAtivas = alertas.filter(a => pendencias.some(p=>p.categoria === a.id));
    const urgentes = categoriasAtivas.some(a=>a.urgente);
    function abrirPendencia(p: Pendencia) {
        const caminho = caminhoPendencia(lado,p);
        if (caminho) navigate(caminho);
        alterarAbertura(false);
    }
    const total = resumo?.total ?? 0;
    const paginaAtual = infinito ? resumo : resumo?.pagina === pagina ? resumo : null;
    const comIcones = minimalista || modernoDesktop;
    const mostrarPendencias = !modernoDesktop || secaoRapida !== "eventos";
    const mostrarEventos = !modernoDesktop || secaoRapida !== "pendencias";
    const temMais = !!resumo && (pagina+1)*20 < resumo.totalGrupos;
    const podeCarregar = infinito && aberta && mostrarEventos && temMais && resumo?.pagina === pagina && !consultandoEventos && !ocupada && !erro;
    const carregarMais = useCallback(() => {
        if (!podeCarregar || ultimoPedido.current === pagina) return;
        ultimoPedido.current = pagina;
        setPagina(p => p+1);
    },[podeCarregar,pagina]);
    useEffect(() => {
        const alvo = sentinela.current;
        if (!podeCarregar || !alvo || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(entradas => {if (entradas.some(e=>e.isIntersecting)) carregarMais();});
        observer.observe(alvo);
        return () => observer.disconnect();
    },[podeCarregar,carregarMais]);
    // Se a janela mudar de tamanho, não mantenha a paginação acumulada no desktop.
    useEffect(() => {ultimoPedido.current = -1;},[infinito]);
    const gatilho = (
        <ActionIcon size={44} className={classes.bell} variant="subtle" aria-label={`${ui("Notificações:")} ${total} ${ui("não lidas")}; ${categoriasAtivas.length} ${ui("categorias de pendências ativas")}`} aria-expanded={aberta} onClick={() => alterarAbertura(!aberta)}>
            <Indicator disabled={total === 0 && !categoriasAtivas.length} label={total > 99 ? "99+" : total || "!"} size={17} color={urgentes || !categoriasAtivas.length ? "red" : "orange"} offset={4}>
                {modernoDesktop ? <IconBell size={22} stroke={1.8} aria-hidden="true"/> : <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>}
            </Indicator>
        </ActionIcon>
    );
    const lista = (<TransicaoConteudo identidade={infinito ? secaoRapida : `${secaoRapida}-${pagina}`}><Stack gap={4} className={visual.lista}>
                    {mostrarPendencias && (infinito || pagina === 0 || (modernoDesktop && secaoRapida === "pendencias")) && categoriasAtivas.length > 0 && <>
                        <Text size="xs" fw={700} c="dimmed" className={visual.secao}>{ui("Pendências ativas").toUpperCase()}</Text>
                        {categoriasAtivas.map(a => {
                            const itens = pendencias.filter(p=>p.categoria===a.id);
                            return <Box key={a.id} p="xs" className={`${chat.pendencia} ${visual.pendencia}`} data-urgente={a.urgente} data-categoria={a.id}>
                                <Group justify="space-between" gap="xs" wrap="wrap">
                                    <Group gap={8} wrap="nowrap" className={visual.tituloPendencia}>{comIcones && <span className={visual.icone}><IconeNotificacao tipo={iconePendencia(a.id)} moderno={modernoDesktop}/></span>}<Text size="sm" fw={600} c={a.urgente?"red":"orange"}>{ui(a.nome)} · {itens[0].total}</Text></Group>
                                    <Badge color={a.urgente?"red":"orange"} variant={minimalista ? "outline" : undefined} size="xs">{a.urgente?ui("Urgente"):ui("Importante")}</Badge>
                                </Group>
                                {totaisPendencia(itens[0]).map(t=><Text key={t.moeda} size="sm" fw={600}>{formatarValor(t.valor,t.moeda)}</Text>)}
                                {itens.slice(0,2).map((p,i)=><UnstyledButton key={i} w="100%" py={4} className={visual.linkPendencia} onClick={()=>abrirPendencia(p)}>{modernoDesktop ? <Group justify="space-between" wrap="nowrap" gap={4}><Text size="sm" lineClamp={1}>{p.titulo}</Text><IconChevronRight size={15} aria-hidden="true"/></Group> : <Text size="sm" lineClamp={1}>{p.titulo} ›</Text>}<Text size="xs" c="dimmed" lineClamp={1}>{p.subtitulo}</Text></UnstyledButton>)}
                                {itens[0].total > 2 && <Button size="compact-xs" variant="subtle" onClick={()=>{navigate(lado === "admin"?"/":"/portal");alterarAbertura(false);}}>{ui("Ver todas no Dashboard")}</Button>}
                            </Box>;
                        })}
                        <Text size="xs" c="dimmed">{ui("Resolva a pendência para retirar o alerta.")}</Text>
                    </>}
                    {mostrarPendencias && erroPendencias && <Text size="xs" c="red">{ui("Não foi possível atualizar os alertas ativos.")}</Text>}
                    {modernoDesktop && secaoRapida === "pendencias" && !categoriasAtivas.length && !erroPendencias && <Text size="sm" c="dimmed" ta="center" py="lg">{ui("Nenhuma pendência ativa.")}</Text>}
                    {mostrarEventos && <>
                    <Text size="xs" fw={700} c="dimmed" mt="xs" className={visual.secao}>{ui("Notificações").toUpperCase()}</Text>
                    {paginaAtual && paginaAtual.itens.length === 0 && (comIcones ? <Stack align="center" gap={6} className={visual.vazio}>
                        <span className={visual.icone}><IconeNotificacao tipo={pagina === 0 && !categoriasAtivas.length && !erroPendencias ? "pronto" : "sino"} tamanho={22}/></span>
                        <Text size="sm" fw={600} ta="center">{pagina === 0 ? ui("Nenhuma notificação") : ui("Nenhum registro nesta página")}</Text>
                        <Text size="xs" c="dimmed" ta="center">{pagina === 0 && categoriasAtivas.length ? ui("As pendências ativas continuam acima.") : ui("Novas notificações aparecerão aqui.")}</Text>
                    </Stack> : <Text size="sm" c="dimmed">{ui("Nenhuma notificação nesta página.")}</Text>)}
                    {paginaAtual?.itens.map(n => (
                        <EntradaNotificacao key={n.id} animar={expressivo&&!reduzirMovimento}><LinhaDeslizante abrir={()=>void marcar(n)} acao={()=>void dispensar(n)} rotulo={ui("Dispensar")} disabled={ocupada}><UnstyledButton disabled={ocupada} onClick={() => void marcar(n)} p="xs" w="100%" bg={n.quantidade ? "var(--mantine-color-default-hover)" : undefined} className={`${chat.evento} ${visual.evento}`} data-nova={n.quantidade > 0} data-importante={n.prioridade === "importante"} style={{cursor: ocupada ? "wait" : "pointer"}}>
                            <Group align="flex-start" justify="space-between" wrap="nowrap" gap="xs">
                                {comIcones && <span className={visual.icone}><IconeNotificacao tipo={n.tipo} moderno={modernoDesktop}/></span>}
                                <Box miw={0} flex={1}>
                                    {n.prioridade === "importante" && <Badge color="orange" variant={minimalista ? "outline" : undefined} size="xs">{ui("Importante")}</Badge>}
                                    <Text size="xs" c="dimmed">{ui(rotulos[n.tipo])} · {new Date(n.criadaEm).toLocaleString(regiaoInterface())}</Text>
                                    <Text size="sm" fw={n.quantidade ? 700 : 500} lineClamp={2} style={{overflowWrap: "anywhere"}}>{tituloNotificacao(n, ui)}</Text>
                                    <Text size="xs" c="dimmed" lineClamp={2} style={{overflowWrap: "anywhere"}}>{resumoNotificacao(n, ui)}</Text>
                                </Box>
                                {n.quantidade > 0 && (minimalista ? <span className={visual.naoLida} aria-label={`${n.quantidade} ${ui("não lida(s)")}`}><i aria-hidden="true"/>{n.quantidade > 1 ? n.quantidade : ui("Nova")}</span> : <Badge color="red" size="sm">{n.quantidade > 1 || n.tipo === "mensagem" ? n.quantidade : ui("Nova")}</Badge>)}
                                {modernoDesktop ? <IconChevronRight size={16} aria-hidden="true"/> : <Text c="dimmed" aria-hidden="true">›</Text>}
                            </Group>
                        </UnstyledButton></LinhaDeslizante></EntradaNotificacao>
                    ))}
                    </>}
                </Stack></TransicaoConteudo>);
    const conteudo = (
        <Stack gap="sm" className={`${chat.notificacoes} ${visual.central}`}>
            {!mobile && (comIcones ? <Group gap={8} wrap="nowrap"><span className={visual.icone}><IconeNotificacao tipo="sino" moderno={modernoDesktop}/></span><Text fw={700}>{ui("Notificações")}</Text>{modernoDesktop && <ActionIcon ml="auto" variant="subtle" aria-label={ui("Atualizar notificações e pendências")} title={ui("Atualizar")} loading={consultandoPendencias || consultandoEventos} disabled={ocupada} onClick={()=>{atualizar();atualizarPendencias();}}><IconRefresh size={18}/></ActionIcon>}</Group> : <Text fw={700}>{ui("Notificações")}</Text>)}
            {mobile && modernoDesktop && <Group justify="flex-end"><Button size="xs" variant="subtle" className="funilador-atualizar" loading={consultandoPendencias || consultandoEventos} disabled={ocupada} leftSection={<IconRefresh size={18}/>} onClick={()=>{ultimoPedido.current=-1;if(infinito && pagina!==0)setPagina(0);else atualizar();atualizarPendencias();}}>{ui("Atualizar")}</Button></Group>}
            <Text size="xs" c="dimmed" aria-live="polite">{!resumo ? (erro ? ui("Resumo indisponível") : ui("Consultando notificações...")) : total ? `${total} ${ui(total === 1 ? "grupo não lido" : "grupos não lidos")}` : ui("Nenhuma notificação não lida")}</Text>
            <Group justify="space-between" gap="xs" wrap="wrap" className={visual.ferramentas}>
                <Button size="compact-xs" variant="subtle" leftSection={modernoDesktop ? <IconChecks size={15}/> : undefined} disabled={!total || ocupada} onClick={() => void marcar()}>{ui("Marcar todas como lidas")}</Button>
                <Button size="compact-xs" color="red" variant="subtle" leftSection={modernoDesktop ? <IconTrash size={15}/> : undefined} disabled={!resumo?.totalGrupos || ocupada} onClick={() => setConfirmarLimpeza(true)}>{ui("Limpar todas")}</Button>
            </Group>
            {confirmarLimpeza && <Alert color="red" title={ui("Limpar todas as notificações?")}>
                <Text size="sm">{ui("Isso remove as notificações, incluindo as não lidas.")}</Text>
                <Group justify="flex-end" mt="xs" gap="xs">
                    <Button size="compact-xs" variant="default" disabled={ocupada} onClick={() => setConfirmarLimpeza(false)}>{ui("Cancelar")}</Button>
                    <Button size="compact-xs" color="red" loading={ocupada} onClick={() => void limpar()}>{ui("Confirmar limpeza")}</Button>
                </Group>
            </Alert>}
            {erro && <Alert color="red" title={ui("Notificações")}>{ui(erro ?? "")}<Button size="compact-xs" variant="subtle" onClick={atualizar}>{ui("Tentar novamente")}</Button></Alert>}
            {modernoDesktop && <SegmentedControl fullWidth size="xs" aria-label={ui("Exibir seção de notificações")} value={secaoRapida} onChange={setSecaoRapida} data={[{label:ui("Tudo"),value:"todas"},{label:`${ui("Pendências")} (${categoriasAtivas.length})`,value:"pendencias"},{label:`${ui("Notificações")} (${total})`,value:"eventos"}]}/>}
            {mostrarEventos && !paginaAtual && !erro && <Carregamento tipo="compacto" texto={ui("Carregando notificações...")}/>}

            {infinito ? <div className="funilador-notificacoes-feed">{lista}</div> : <ScrollArea.Autosize className="funilador-notificacoes-rolagem" mah={mobile ? "calc(100dvh - 210px)" : modernoDesktop ? "min(380px, max(100px, calc(100dvh - 330px)))" : "min(380px, 55dvh)"} offsetScrollbars>{lista}</ScrollArea.Autosize>}
            {infinito && mostrarEventos && resumo && <div ref={sentinela} className="funilador-notificacoes-fim">
                {consultandoEventos || resumo.pagina !== pagina ? (erro ? <Button variant="light" onClick={atualizar}>{ui("Tentar novamente")}</Button> : <Carregamento tipo="compacto" texto={ui("Carregando notificações...")}/>) : temMais ? <Button variant="light" fullWidth disabled={!podeCarregar} onClick={carregarMais}>{ui("Carregar mais notificações")}</Button> : <Text size="xs" c="dimmed" ta="center">{ui("Você chegou ao fim das notificações.")}</Text>}
            </div>}
            {!infinito && mostrarEventos && paginaAtual && <Group justify="space-between" gap="xs" className={visual.paginacao}>
                <Button size="compact-xs" variant="default" disabled={pagina === 0 || ocupada} onClick={() => {setPagina(p => p - 1);}}>{ui("Mais recentes")}</Button>
                <Text size="xs" c="dimmed">{ui("Página")}{" "}{pagina + 1}</Text>
                <Button size="compact-xs" variant="default" disabled={(pagina + 1) * 20 >= paginaAtual.totalGrupos || ocupada} onClick={() => {setPagina(p => p + 1);}}>{ui("Anteriores")}</Button>
            </Group>}
        </Stack>
    );


    //notificações no celular
    if (mobile) return (
        <>
            {gatilho}
            <Modal opened={aberta} onClose={() => alterarAbertura(false)} title={ui("Notificações")} fullScreen classNames={modernoDesktop ? {content:"funilador-notificacoes-mobile",body:"funilador-notificacoes-mobile-corpo"} : undefined} transitionProps={{transition:"fade",duration: reduzirMovimento || !modernoDesktop ? 0 : 240}}>
                {conteudo}
            </Modal>
        </>
    );

    return (
        <Popover opened={aberta} onChange={alterarAbertura} position="bottom-end" width={modernoDesktop ? 440 : minimalista ? 400 : 360} shadow="md" withinPortal middlewares={{flip: true, shift: true}} transitionProps={reduzirMovimento ? {duration:0} : minimalista ? {transition:"fade",duration:120} : modernoDesktop ? {transition:"pop-top-right",duration:170} : undefined}>
            <Popover.Target>{gatilho}</Popover.Target>
            <Popover.Dropdown p="sm" className={`${classes.notificationDropdown} ${visual.dropdown}`}>{conteudo}</Popover.Dropdown>
        </Popover>
    );
}
