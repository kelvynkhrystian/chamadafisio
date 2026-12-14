import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { Calendar } from "@/components/ui/pulso-server-icons";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { MARIANA_LOGO, MARIANA_NAME } from "@/lib/mariana-brand";
import styles from "./mariana-hero.module.css";

const benefits = [
  {
    title: "Movimento",
    subtitle: "Que reabilita",
    icon: "/mariana/movimento.svg",
  },
  {
    title: "Saúde",
    subtitle: "Com precisão",
    icon: "/mariana/saude.svg",
  },
  {
    title: "Bem-estar",
    subtitle: "Que transforma",
    icon: "/mariana/bem-estar.svg",
  },
];

function HeroWrittenText({ text }: { text: string }) {
  const words = text.trim().split(/\s+/u);
  const letterCount = Array.from(words.join("")).length;
  const intervalMs = 560 / Math.max(1, letterCount - 1);
  let letterIndex = 0;

  return words.map((word, wordIndex) => (
    <Fragment key={wordIndex}>
      {wordIndex > 0 && " "}
      <span className="hero-written-word">
        <span className="hero-written-text">{word}</span>
        <svg className="hero-written-outline" aria-hidden="true">
          <text x="0" y="50%" dominantBaseline="central">
            {Array.from(word, (letter, index) => (
              <tspan key={index} style={{ animationDelay: `${letterIndex++ * intervalMs}ms` }}>
                {letter}
              </tspan>
            ))}
          </text>
        </svg>
      </span>
    </Fragment>
  ));
}

interface MarianaHeroProps {
  subtitle: string;
  registration?: string | null;
  whatsappUrl?: string | null;
}

export function MarianaHero({ subtitle, registration, whatsappUrl }: MarianaHeroProps) {
  const whatsappContent = (
    <>
      <WhatsAppIcon className={styles.actionIcon} variant="white" />
      <span><HeroWrittenText text="CHAMAR NO WHATSAPP" /></span>
    </>
  );

  return (
    <section id="inicio" className={`public-floral-background ${styles.hero}`} aria-labelledby="mariana-name">
      <div className={styles.layout}>
        <div id="hero-media-container" className={styles.visual}>
          <Image
            src={MARIANA_LOGO}
            alt=""
            width={1292}
            height={1217}
            sizes="(min-width: 65rem) 480px, (min-width: 40rem) 340px, 80vw"
            className={styles.logo}
          />
          <Image
            src="/mariana/retrato.png"
            alt={`Retrato de ${MARIANA_NAME}`}
            width={1254}
            height={1254}
            sizes="(min-width: 65rem) 540px, (min-width: 40rem) 400px, 90vw"
            loading="eager"
            fetchPriority="high"
            className={styles.portrait}
          />
        </div>

        <div className={styles.content}>
          <div className={styles.intro}>
            {registration && <p className={styles.registration}><HeroWrittenText text={registration} /></p>}
            <h1 id="mariana-name" className={`minisite-name ${styles.name}`}>
              <HeroWrittenText text="Mariana" />{" "}
              <span className={styles.nameLastLine}><HeroWrittenText text="de Oliveira" /></span>
            </h1>
            <p className={styles.profession}><HeroWrittenText text="FISIOTERAPEUTA" /></p>
            <p className={styles.subtitle}><HeroWrittenText text={subtitle} /></p>
          </div>

          <div className={styles.actions}>
            <Link href="/agendar" transitionTypes={["booking-forward"]} className={styles.booking}>
              <Calendar className={styles.actionIcon} aria-hidden="true" />
              <span><HeroWrittenText text="AGENDE SUA CONSULTA" /></span>
            </Link>
            {whatsappUrl ? (
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={styles.whatsapp}>
                {whatsappContent}
              </a>
            ) : (
              <button type="button" className={styles.whatsapp} disabled title="Contato ainda não configurado">
                {whatsappContent}
              </button>
            )}
          </div>

          <ul className={styles.benefits}>
            {benefits.map(({ title, subtitle, icon }) => (
              <li key={title}>
                <Image src={icon} alt="" width={64} height={64} />
                <strong><HeroWrittenText text={title.toLocaleUpperCase("pt-BR")} /></strong>
                <span><HeroWrittenText text={subtitle.toLocaleUpperCase("pt-BR")} /></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
