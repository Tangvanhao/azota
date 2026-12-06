import React, { useEffect } from 'react';
import { AzotaLayout } from './components/AzotaLayout';
import { CreateExamView } from './components/CreateExamView';
import { DashboardView } from './components/DashboardView';
import { ExamCenterView } from './components/ExamCenterView';
import { ExamsManagerView } from './components/ExamsManagerView';
import { PracticeHubView } from './components/PracticeHubView';
import { PracticeSessionView } from './components/PracticeSessionView';
import { QuestionBankView } from './components/QuestionBankView';
import { ResultsView } from './components/ResultsView';
import { SubmissionDetailView } from './components/SubmissionDetailView';
import { TakeExamView } from './components/TakeExamView';
import { AzotaProvider, useAzota } from './context/AzotaContext';

const AzotaRouter: React.FC = () => {
  const { view, exams, openTakeExam, openPracticeExam } = useAzota();

  // Scroll smoothly to top on view transitions
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [view]);

  // Support shareable Azota exam & practice URLs like /?exam=AZ-TOAN12 or /?practice=AZ-TOAN12&minutes=15
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const examCode = params.get('exam');
    const practiceCode = params.get('practice');
    const minutesParam = Number(params.get('minutes') || 0);

    if (examCode) {
      const target = exams.find(
        (e) => e.code.toUpperCase() === examCode.trim().toUpperCase()
      );
      if (target) {
        openTakeExam(target.id);
      }
    } else if (practiceCode) {
      const target = exams.find(
        (e) => e.code.toUpperCase() === practiceCode.trim().toUpperCase()
      );
      if (target) {
        openPracticeExam(target, {
          durationMinutes: minutesParam > 0 ? minutesParam : 0,
          shuffleQuestions: target.config.shuffleQuestions,
          shuffleAnswers: target.config.shuffleAnswers,
        });
      }
    }
    // Only evaluate deep link on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderView = () => {
    switch (view) {
      case 'dashboard':
        return <DashboardView />;
      case 'exams':
        return <ExamsManagerView />;
      case 'create_exam':
        return <CreateExamView />;
      case 'exam_center':
        return <ExamCenterView />;
      case 'take_exam':
        return <TakeExamView />;
      case 'practice_hub':
        return <PracticeHubView />;
      case 'practice_session':
        return <PracticeSessionView />;
      case 'question_bank':
        return <QuestionBankView />;
      case 'results':
        return <ResultsView />;
      case 'submission_detail':
        return <SubmissionDetailView />;
      default:
        return <DashboardView />;
    }
  };

  return <AzotaLayout>{renderView()}</AzotaLayout>;
};

export function App() {
  return (
    <AzotaProvider>
      <AzotaRouter />
    </AzotaProvider>
  );
}

export default App;
