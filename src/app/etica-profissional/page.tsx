import { Metadata } from "next";
import { LegalPageView } from "@/components/legal-page-view";

export const metadata: Metadata = {
  title: "Ética Profissional | Chamada Fisio",
  description: "Princípios éticos e sigilo profissional no atendimento fisioterapêutico.",
};

export default function EticaProfissionalPage() {
  return <LegalPageView slug="ethics" defaultTitle="Ética Profissional e Sigilo Terapêutico" />;
}
