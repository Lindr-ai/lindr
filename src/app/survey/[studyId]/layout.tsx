export const metadata = {
  title: 'Personality Rating Survey',
  description: 'Rate text samples on personality dimensions',
};

export default function SurveyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      {children}
    </div>
  );
}
