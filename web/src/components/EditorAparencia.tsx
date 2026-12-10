import { useInterface } from "../i18n/interface";
import { PreferenciasExpressivas } from "./expressivo/PreferenciasExpressivas";
import { useState } from "react";
import type { CSSProperties } from "react";
import { Button, DEFAULT_THEME, Group, Radio, Stack, Text, UnstyledButton } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { aparenciaPadrao, coresAparencia, paletasAparencia, obterEscalasPaleta, escalasClaras } from "../lib/aparencia";
import type { Aparencia } from "../lib/aparencia";

const estilos = [{id:"minimalista",nome:"Minimalista",descricao:"Contornos simples e pouca ornamentação"},{id:"moderno",nome:"Moderno",descricao:"Equilíbrio entre superfícies e destaque"},{id:"expressivo",nome:"Expressivo",descricao:"Mais cor, relevo e identidade visual"}] as const;
const densidades = [{id:"compacta",nome:"Compacta"},{id:"normal",nome:"Normal"},{id:"confortavel",nome:"Confortável"}] as const;

function MarcaSelecao() {return <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;}

export function EditorAparencia({inicial, salvando, salvar}: {inicial:Aparencia; salvando:boolean; salvar:(valor:Aparencia)=>void}) {
    const ui = useInterface();
    const [rascunho,setRascunho] = useState(inicial);
    const escuroSistema = useMediaQuery("(prefers-color-scheme: dark)", true, {getInitialValueInEffect:false});
    const escuro = rascunho.tema === "dark" || (rascunho.tema === "auto" && escuroSistema);
    const cor = coresAparencia.find(c => c.id === rascunho.acento)!;
    const paleta = obterEscalasPaleta(rascunho.paleta) ?? DEFAULT_THEME.colors;
    const clara = escalasClaras[rascunho.paleta];
    const fundo = escuro ? paleta.dark[7] : clara[2];
    const superficie = escuro ? paleta.dark[6] : clara[0];
    const texto = escuro ? paleta.dark[0] : clara[9];
    const contorno = escuro ? paleta.dark[4] : clara[4];
    const alterado = Object.keys(inicial).some(c => inicial[c as keyof Aparencia] !== rascunho[c as keyof Aparencia]);
    function alterar<K extends keyof Aparencia>(chave:K, valor:Aparencia[K]) {setRascunho(a => ({...a,[chave]:valor}));}
    return <Stack gap="md" className="funilador-editor-aparencia">
        <Radio.Group className="funilador-preferencia-secao" label={ui("Tema")} value={rascunho.tema} onChange={v => {if(v === "light" || v === "dark" || v === "auto") alterar("tema",v);}}>
            <Group gap="sm" mt={6} className="funilador-preferencia-opcoes"><Radio value="light" label={ui("Claro")} disabled={salvando}/><Radio value="dark" label={ui("Escuro")} disabled={salvando}/><Radio value="auto" label={ui("Sistema")} disabled={salvando}/></Group>
        </Radio.Group>
        <div className="funilador-preferencia-secao"><Text size="sm" fw={500}>{ui("Paleta de superfícies")}</Text>
            <div className="funilador-paletas" role="group" aria-label={ui("Paleta de superfícies")}>
                {paletasAparencia.map(p=>{const escala=obterEscalasPaleta(p.id) ?? DEFAULT_THEME.colors; const luz=escalasClaras[p.id]; return <UnstyledButton key={p.id} type="button" className="funilador-paleta" aria-label={`${ui(p.nome)} — ${ui(p.descricao)}`} title={ui(p.descricao)} aria-pressed={p.id===rascunho.paleta} disabled={salvando} onClick={()=>alterar("paleta",p.id)}>
                    <span className="funilador-paleta-amostra" style={{background:escuro?escala.dark[7]:luz[2],color:escuro?escala.dark[0]:luz[9],borderColor:escuro?escala.dark[4]:luz[4]}}><span style={{background:escuro?escala.dark[5]:luz[0]}}/><span style={{background:escuro?escala.dark[3]:luz[3]}}/>{p.id===rascunho.paleta && <MarcaSelecao/>}</span>
                    <Text component="span" size="xs" fw={p.id===rascunho.paleta?700:400}>{ui(p.nome)}</Text>
                </UnstyledButton>;})}
            </div><Text size="xs" c="dimmed" mt={4}>{ui("Paletas claras foscas e escuras independentes, sem alterar a cor de destaque.")}</Text>
        </div>
        <Radio.Group className="funilador-preferencia-secao" label={ui("Estilo da interface")} value={rascunho.estilo} onChange={v => {const e=estilos.find(x=>x.id===v); if(e) alterar("estilo",e.id);}}>
            <Stack gap={6} mt={6}>{estilos.map(e => <Radio key={e.id} value={e.id} className="funilador-estilo-opcao" label={<span className="funilador-estilo-rotulo">{ui(e.nome)}<span className="funilador-estilo-amostra" data-estilo={e.id} aria-hidden="true"><i/><i/><i/><i/></span></span>} description={ui(e.descricao)} disabled={salvando}/>)}</Stack>
        </Radio.Group>
        <div className="funilador-preferencia-secao"><Text size="sm" fw={500}>{ui("Cor de destaque ·")}{" "}{ui(cor.nome)}</Text>
            <Group gap={8} mt={6} role="group" aria-label={ui("Cor de destaque")}>
                {coresAparencia.map(c => <UnstyledButton key={c.id} type="button" className="funilador-amostra-cor" title={ui(c.nome)} aria-label={ui(c.nome)} aria-pressed={c.id===rascunho.acento} disabled={salvando} onClick={()=>alterar("acento",c.id)} style={{background:c.cor}}>{c.id===rascunho.acento && <MarcaSelecao/>}</UnstyledButton>)}
            </Group>
            <Text size="xs" c="dimmed" mt={4}>{ui("As cores de alertas e estados financeiros são preservadas.")}</Text>
        </div>
        <Radio.Group className="funilador-preferencia-secao" label={ui("Densidade")} value={rascunho.densidade} onChange={v=>{const d=densidades.find(x=>x.id===v);if(d) alterar("densidade",d.id);}}>
            <Group gap="sm" mt={6} className="funilador-preferencia-opcoes">{densidades.map(d=><Radio key={d.id} value={d.id} label={ui(d.nome)} disabled={salvando}/>)}</Group>
        </Radio.Group>
        <Radio.Group className="funilador-preferencia-secao" label={ui("Movimento")} description={ui("A preferência de movimento reduzido do dispositivo sempre será respeitada.")} value={rascunho.movimento} onChange={v=>{if(v==="sistema" || v==="reduzido") alterar("movimento",v);}}>
            <Stack gap={6} mt={6}><Radio value="sistema" label={ui("Seguir sistema")} disabled={salvando}/><Radio value="reduzido" label={ui("Reduzir animações")} disabled={salvando}/></Stack>
        </Radio.Group>
        <div className="funilador-preferencia-secao funilador-preferencia-previa">
            <Group justify="space-between" align="center" gap={6} mb={6}><Text size="sm" fw={500}>{ui("Prévia")}</Text><Text size="xs" c="dimmed" className="funilador-previa-identidade">{ui(estilos.find(e=>e.id===rascunho.estilo)?.nome ?? "")} · {escuro ? ui("Escuro") : ui("Claro")}</Text></Group>
            <div className="funilador-previa" data-estilo={rascunho.estilo} data-densidade={rascunho.densidade} style={{background:fundo,color:texto,borderColor:contorno, "--previa-acento":cor.cor} as CSSProperties}>
                <div className="funilador-previa-topo"><Text fw={700} size="sm">{ui("Visão geral")}</Text><span className="funilador-previa-tag" aria-hidden="true">{ui("Painel")}</span></div>
                <div className="funilador-previa-grade">{[{nome:"Projetos ativos",valor:4},{nome:"Solicitações",valor:2}].map(d=><div key={d.nome} className="funilador-previa-card" style={{background:superficie}}><Text size="xs">{ui(d.nome)}</Text><Text fw={700} size="xl">{d.valor}</Text></div>)}</div>
                <div className="funilador-previa-registro" style={{background:superficie}}><span className="funilador-previa-ponto" aria-hidden="true"/><span>{ui("Projeto de exemplo")}</span><span className="funilador-previa-situacao">{ui("Em andamento")}</span></div>
                <div className="funilador-previa-botao">{ui("Novo projeto")}</div>
            </div><Text size="xs" c="dimmed" mt={4}>{ui("Dados ilustrativos. A aplicação inteira muda ao salvar.")}</Text>
        </div>
        {rascunho.estilo === "expressivo" && <PreferenciasExpressivas/>}
        <div className="funilador-preferencia-rodape">
            <Text size="xs" c="dimmed" role="status" className="funilador-preferencia-status">{alterado ? ui("Alterações ainda não salvas") : ui("Nenhuma alteração pendente")}</Text>
            <div className="funilador-preferencia-acoes">
                <Button loading={salvando} disabled={!alterado} onClick={()=>salvar(rascunho)}>{ui("Salvar preferências")}</Button>
                <Button variant="default" disabled={salvando} onClick={()=>setRascunho({...aparenciaPadrao})}>{ui("Restaurar padrão")}</Button>
                <Button variant="subtle" color="gray" disabled={salvando || !alterado} className="funilador-preferencia-descartar" onClick={()=>setRascunho({...inicial})}>{ui("Descartar alterações")}</Button>
            </div>
        </div>
    </Stack>;
}
