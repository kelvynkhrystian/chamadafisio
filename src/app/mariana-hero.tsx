import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { Calendar } from "@/components/ui/pulso-server-icons";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import type { HeroBenefitItem } from "@/lib/minisite-icons";
import styles from "./mariana-hero.module.css";

function HeroWrittenText({ text }: { text: string }) {
  const words = text.trim().split(/\s+/u);
  const letterCount = Array.from(words.join("")).length;
  const intervalMs = 1400 / Math.max(1, letterCount - 1);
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
  name: string;
  title: string;
  subtitle: string;
  logoUrl: string;
  portraitUrl: string;
  benefits: HeroBenefitItem[];
  registration?: string | null;
  whatsappUrl?: string | null;
}

export function MarianaHero({ name, title, subtitle, logoUrl, portraitUrl, benefits, registration, whatsappUrl }: MarianaHeroProps) {
  const [firstName, ...lastNames] = name.trim().split(/\s+/u);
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
            src={logoUrl}
            alt=""
            width={1292}
            height={1217}
            unoptimized={!logoUrl.startsWith("/mariana/")}
            sizes="(min-width: 65rem) 480px, (min-width: 40rem) 340px, 80vw"
            className={styles.logo}
          />
          <Image
            src={portraitUrl}
            alt={`Retrato de ${name}`}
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
              <HeroWrittenText text={firstName} />
              {lastNames.length > 0 && <>{" "}<span className={styles.nameLastLine}><HeroWrittenText text={lastNames.join(" ")} /></span></>}
            </h1>
            <p className={styles.profession}><HeroWrittenText text={title.toLocaleUpperCase("pt-BR")} /></p>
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

          {benefits.length > 0 && <ul className={styles.benefits} style={{ gridTemplateColumns: `repeat(${Math.min(benefits.length, 3)}, minmax(0, 1fr))` }}>
            {benefits.map(({ id, title, subtitle, icon, customIconUrl }) => (
              <li key={id}>
                <div className={styles.benefitIcon} aria-hidden="true">
                  <ThemeIcon iconName={icon} customIconUrl={customIconUrl} alt="" className="size-full" />
                </div>
                <strong><HeroWrittenText text={title.toLocaleUpperCase("pt-BR")} /></strong>
                {subtitle && <span><HeroWrittenText text={subtitle.toLocaleUpperCase("pt-BR")} /></span>}
              </li>
            ))}
          </ul>}
        </div>
      </div>
    </section>
  );
}
