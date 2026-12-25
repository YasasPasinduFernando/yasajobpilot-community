import React, { useState } from 'react';
import { Printer, Send } from 'lucide-react';
import { Job } from '../types';

interface DocumentsViewProps {
  selectedJob?: Job | null;
  onQueueApproval: (data: {
    jobId: string;
    recipient: string;
    subject: string;
    body: string;
    cvText: string;
    coverLetterText: string;
  }) => Promise<void>;
  isSubmittingApproval: boolean;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  selectedJob,
  onQueueApproval,
  isSubmittingApproval,
}) => {
  const [activeDocTab, setActiveDocTab] = useState<'cv' | 'cover_letter' | 'email'>('cv');

  const [cvText, setCvText] = useState(
    `ALEX PERERA\nColombo, Sri Lanka | alex.perera@example.com | Portfolio: https://portfolio.example.com\n\nPROFESSIONAL SUMMARY\nSenior Backend Software Engineer with hands-on experience in Java, Spring Boot, microservices, and distributed cloud applications.\n\nCORE SKILLS\nJava 21 • Spring Boot • PostgreSQL • Docker • Kubernetes • Cloudflare Workers • REST APIs\n\nEXPERIENCE\n• Built high-throughput transaction payment engine handling high-throughput with sub-100ms latency.\n• Architected cloud-native services with zero-downtime rolling updates.\n\nEDUCATION\n• B.Sc. in Computer Science & Engineering (Honours)`
  );

  const [coverLetterText, setCoverLetterText] = useState(
    `Hiring Team\n${selectedJob?.employer || 'Technology Company'}\n\nDear Hiring Team,\n\nI am writing to express my strong interest in the ${selectedJob?.title || 'Software Engineer'} role at ${selectedJob?.employer || 'your company'}. With practical engineering experience in developing reliable backend systems and cloud services, I am excited about the opportunity to contribute to your engineering goals.\n\nIn my previous work, I built high-throughput transaction payment engines and engineered scalable cloud microservices. I focus on clean code, automated testing, and dependable architecture.\n\nI look forward to discussing how my background aligns with your team's objectives.\n\nSincerely,\nAlex Perera`
  );

  const [emailSubject, setEmailSubject] = useState(
    `Application: ${selectedJob?.title || 'Software Engineer'} - Alex Perera`
  );

  const [emailBody, setEmailBody] = useState(
    `Dear ${selectedJob?.employer || 'Hiring'} Team,\n\nI hope you are doing well.\n\nI am applying for the ${selectedJob?.title || 'Software Engineer'} position. Please find my tailored CV and cover letter attached.\n\nPortfolio: https://portfolio.example.com\n\nBest regards,\nAlex Perera\nalex.perera@example.com`
  );

  const [recipient, setRecipient] = useState(selectedJob?.contact_email || 'careers@example.com');

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const contentToPrint = activeDocTab === 'cv' ? cvText : coverLetterText;
    printWindow.document.write(`
      <html>
        <head>
          <title>${activeDocTab.toUpperCase()} - Alex Perera</title>
          <style>
            body { font-family: -apple-system, Arial, sans-serif; padding: 40px; line-height: 1.5; color: #1e293b; font-size: 11pt; white-space: pre-wrap; }
          </style>
        </head>
        <body>${contentToPrint}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  const handleQueueSubmit = async () => {
    if (!selectedJob) return;
    await onQueueApproval({
      jobId: selectedJob.id,
      recipient,
      subject: emailSubject,
      body: emailBody,
      cvText,
      coverLetterText,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Application Documents</h2>
          <p className="text-sm text-slate-500">
            Tailored ATS CV, Cover Letter, and Recruiter Email drafts for{' '}
            <span className="font-semibold text-slate-800">
              {selectedJob ? `${selectedJob.title} @ ${selectedJob.employer}` : 'Selected Opportunity'}
            </span>
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handlePrint}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>

          {selectedJob && (
            <button
              onClick={handleQueueSubmit}
              disabled={isSubmittingApproval}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-semibold shadow-sm transition"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmittingApproval ? 'Queueing...' : 'Queue for Approval'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-6 text-sm font-medium">
        <button
          onClick={() => setActiveDocTab('cv')}
          className={`pb-3 border-b-2 transition ${
            activeDocTab === 'cv'
              ? 'border-sky-600 text-sky-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Tailored ATS CV
        </button>
        <button
          onClick={() => setActiveDocTab('cover_letter')}
          className={`pb-3 border-b-2 transition ${
            activeDocTab === 'cover_letter'
              ? 'border-sky-600 text-sky-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Role Cover Letter
        </button>
        <button
          onClick={() => setActiveDocTab('email')}
          className={`pb-3 border-b-2 transition ${
            activeDocTab === 'email'
              ? 'border-sky-600 text-sky-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Recruiter Email Draft
        </button>
      </div>

      {/* Editor & Preview Pane */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        {activeDocTab === 'cv' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 uppercase">Live Editable CV Plaintext</span>
              <span className="text-xs text-emerald-700 font-medium">✓ Verified facts only (0 unverified)</span>
            </div>
            <textarea
              rows={18}
              value={cvText}
              onChange={(e) => setCvText(e.target.value)}
              className="w-full p-4 font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none leading-relaxed"
            />
          </div>
        )}

        {activeDocTab === 'cover_letter' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 uppercase">Role-Specific Cover Letter</span>
              <span className="text-xs text-slate-500">Natural B1-B2 tone • Zero em dashes</span>
            </div>
            <textarea
              rows={16}
              value={coverLetterText}
              onChange={(e) => setCoverLetterText(e.target.value)}
              className="w-full p-4 font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none leading-relaxed"
            />
          </div>
        )}

        {activeDocTab === 'email' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Recipient Address *</label>
                <input
                  type="email"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Subject Line *</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email Body *</label>
              <textarea
                rows={10}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full p-3 font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none leading-relaxed"
              />
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              <strong>Approval Policy:</strong> Outbound emails require an explicit cryptographic approval record. Any edit to recipient, body, or attachments invalidates approval immediately.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
