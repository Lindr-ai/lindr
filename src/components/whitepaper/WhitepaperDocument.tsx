import { Document } from "@react-pdf/renderer";
import { CoverPage } from "./CoverPage";
import { MethodologyPage } from "./MethodologyPage";
import { CaseStudyPage } from "./CaseStudyPage";

export function WhitepaperDocument() {
  return (
    <Document
      title="Quantifying LLM Personality - Lindr Technical Whitepaper"
      author="Lindr"
      subject="A Technical Framework for Behavioral Consistency"
      keywords="LLM, personality, evaluation, monitoring, fine-tuning, AI"
    >
      <CoverPage />
      <MethodologyPage />
      <CaseStudyPage />
    </Document>
  );
}
