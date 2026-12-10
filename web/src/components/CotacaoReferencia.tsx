import { formatarPrazo } from "../lib/comercial";
import { useEffect, useState } from "react";
import { ActionIcon, Alert, Button, Card, Group, Popover, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { IconHelpCircle } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../lib/api-fetch";
import { useInterface } from "../i18n/interface";
import { CampoData } from "./CampoData";

type Cotacao = {fonte:"BCB_PTAX"; par:"USD/BRL"; dataSolicitada:string; dataCotacao:string; horarioPublicado:string; compra:string; venda:string; consultadaEm:string; cacheDesatualizado:boolean};
const hoje = () => new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

export function CotacaoReferencia() {
    const ui = useInterface();
    const {i18n} = useTranslation();
    const regiao = i18n.resolvedLanguage === "en" ? "en-US" : "pt-BR";
    const [data,setData] = useState(hoje);
    const [resultado,setResultado] = useState<Cotacao|null>(null);
    const [erro,setErro] = useState<string|null>(null);
    const [carregando,setCarregando] = useState(false);
    const [revisao,setRevisao] = useState(0);
    const taxa = (valor:string) => new Intl.NumberFormat(regiao,{style:"currency",currency:"BRL",currencyDisplay:"code",minimumFractionDigits:4,maximumFractionDigits:6}).format(Number(valor));
    useEffect(() => {
        if (!data) return;
        const controller = new AbortController();
        const executar = async () => {
            setCarregando(true);setErro(null);setResultado(null);
            try {
                const resposta = await apiFetch(`/api/dashboard/financeiro/cambio?${new URLSearchParams({data})}`,{cache:"no-store",signal:controller.signal});
                const corpo = await resposta.json();
                if (!resposta.ok) throw new Error(typeof corpo.erro === "string" ? corpo.erro : "Serviço cambial temporariamente indisponível.");
                if (!controller.signal.aborted) setResultado(corpo as Cotacao);
            } catch (e) {
                if (!controller.signal.aborted) setErro(e instanceof Error && ["Data de cotação inválida.","Nenhuma cotação encontrada no período consultado."].includes(e.message) ? e.message : "Serviço cambial temporariamente indisponível.");
            } finally {if (!controller.signal.aborted) setCarregando(false);}
        };
        void executar();
        return () => controller.abort();
    },[data,revisao]);
    return <Card withBorder padding="sm"><Stack gap="sm">
        <Group justify="space-between" wrap="nowrap"><Title order={3}>{ui("Referência cambial — USD/BRL")}</Title>
            <Popover width="min(330px, 85vw)" position="bottom-end" withArrow trapFocus>
                <Popover.Target><ActionIcon variant="subtle" aria-label={ui("Entender a PTAX")}><IconHelpCircle size={20} aria-hidden="true"/></ActionIcon></Popover.Target>
                <Popover.Dropdown><Stack gap="xs"><Text size="sm"><strong>{ui("PTAX compra")}: </strong>{ui("Referência de compra de USD em BRL, do ponto de vista do mercado de câmbio.")}</Text><Text size="sm"><strong>{ui("PTAX venda")}: </strong>{ui("Referência de venda de USD em BRL, do ponto de vista do mercado de câmbio.")}</Text><Text size="xs" c="dimmed">{ui("A PTAX é uma referência oficial, não garante a taxa efetiva do banco ou da corretora. Não altera contratos, recebimentos ou totais.")}</Text></Stack></Popover.Dropdown>
            </Popover></Group>
        <Text size="xs" c="dimmed">{ui("Consulta de fechamento PTAX do Banco Central. Apenas referência; não altera contratos, recebimentos ou totais.")}</Text>
        <Group align="end" wrap="wrap">
            <CampoData label={ui("Data de referência")} value={data} minDate="1994-07-01" maxDate={hoje()} required disabled={carregando} onChange={v=>{setData(v);setResultado(null);setErro(null);}}/>
            <Button variant="light" loading={carregando} disabled={!data} onClick={()=>setRevisao(v=>v+1)}>{ui("Consultar PTAX")}</Button>
        </Group>
        {erro && <Alert color="orange">{ui(erro)}</Alert>}
        {resultado && <Stack gap="xs" aria-live="polite">
            {resultado.cacheDesatualizado && <Alert color="orange">{ui("Provedor indisponível. Exibindo a última consulta em cache.")}</Alert>}
            {resultado.dataCotacao !== resultado.dataSolicitada && <Alert color="blue">{ui("Não há fechamento para a data solicitada. Exibindo o último fechamento anterior disponível.")}</Alert>}
            <SimpleGrid cols={{base:1,xs:2}}>
                <Stack gap={2}><Text size="xs" c="dimmed">{ui("PTAX compra")}</Text><Text fw={700} size="lg">{taxa(resultado.compra)}</Text></Stack>
                <Stack gap={2}><Text size="xs" c="dimmed">{ui("PTAX venda")}</Text><Text fw={700} size="lg">{taxa(resultado.venda)}</Text></Stack>
            </SimpleGrid>
            <Text size="xs" c="dimmed">{ui("Data da cotação")}: {formatarPrazo(resultado.dataCotacao)} · {ui("Fonte")}: BCB / PTAX · {ui("BRL por 1 USD")}</Text>
            <Text size="xs" c="dimmed">{ui("Consultada em")}: {new Intl.DateTimeFormat(regiao,{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(resultado.consultadaEm))} (BRT)</Text>
        </Stack>}
    </Stack></Card>;
}
