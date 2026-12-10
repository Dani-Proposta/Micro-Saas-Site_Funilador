import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { Badge, Group, Text, ThemeIcon, Title, useComputedColorScheme } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconFolder, IconMessageCircle, IconLock } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useMovimentoReduzido } from "../lib/contextoAparencia";

type Props = {children: ReactNode; etapa: "login" | "recuperacao" | "convite"};

export function MolduraAcesso({children, etapa}: Props) {
    const {t} = useTranslation("auth");
    const desktop = useMediaQuery("(min-width: 48em)", false, {getInitialValueInEffect:false});
    const reduzir = useMovimentoReduzido();
    const tema = useComputedColorScheme("light", {getInitialValueInEffect: true});
    const logo = tema === "dark" ? "claro" : "escuro";
    return <div className="funilador-acesso">
        {!desktop && <motion.div className="funilador-acesso-mobile-marca" initial={reduzir?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:reduzir?0:.3}}><img src="/brand/funilador-emblema.svg" width={48} height={48} alt="" aria-hidden="true"/><Title order={1}>Funilador</Title><Text c="dimmed" size="sm">{t(`frame.${etapa}`)}</Text></motion.div>}
        {desktop && <motion.aside className="funilador-acesso-apresentacao" initial={reduzir ? false : {opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:reduzir?0:.36}}>
            <Group gap="sm"><img src={`/brand/funilador-logo-${logo}.svg`} alt="Funilador" width={190} height={60} style={{display:"block",maxWidth:"100%",height:"auto"}}/></Group>
            <div className="funilador-acesso-intro"><Badge variant="light">{t(`frame.${etapa}`)}</Badge><Title order={1}>{t("frame.headlineFirst")}<br/>{t("frame.headlineSecond")}</Title><Text c="dimmed">{t("frame.intro")}</Text></div>
            <div className="funilador-acesso-recursos">
                <Group wrap="nowrap"><ThemeIcon variant="light" radius="md" size={36}><IconFolder size={20} aria-hidden="true"/></ThemeIcon><Text size="sm">{t("frame.projects")}</Text></Group>
                <Group wrap="nowrap"><ThemeIcon variant="light" radius="md" size={36}><IconMessageCircle size={20} aria-hidden="true"/></ThemeIcon><Text size="sm">{t("frame.communication")}</Text></Group>
                <Group wrap="nowrap"><ThemeIcon variant="light" radius="md" size={36}><IconLock size={20} aria-hidden="true"/></ThemeIcon><Text size="sm">{t("frame.individual")}</Text></Group>
            </div>
            <Text size="xs" c="dimmed">{t("frame.footer")}</Text>
        </motion.aside>}
        <div className="funilador-acesso-formulario">{children}</div>
    </div>;
}
