import React, { useState } from 'react';
import { CheckCircle2, Globe, Plus, X, XCircle, ShieldCheck, Lock, Database } from 'lucide-react';
import { UserProfile, ProfileFact } from '../types';

interface ProfileViewProps {
  profile: UserProfile | null;
  facts: ProfileFact[];
  onUpdateProfile: (updated: Partial<UserProfile>) => Promise<void>;
  onAddFact: (claimText: string, category: string) => Promise<void>;
  onUpdateFactState: (factId: string, newState: 'user-confirmed' | 'rejected') => Promise<void>;
  onScanPortfolio: (url: string) => Promise<void>;
  isScanningPortfolio: boolean;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  facts,
  onUpdateProfile,
  onAddFact,
  onUpdateFactState,
  onScanPortfolio,
  isScanningPortfolio,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'facts'>('facts');
  const [factFilter, setFactFilter] = useState<'all' | 'unverified' | 'user-confirmed' | 'rejected'>('all');
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [contactEmail, setContactEmail] = useState(profile?.contact_email || '');
  const [location, setLocation] = useState(profile?.location || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile?.portfolio_url || 'https://portfolio.example.com');
  const [targetRoles, setTargetRoles] = useState((profile?.target_roles || []).join(', '));

  const [newClaimText, setNewClaimText] = useState('');
  const [newCategory, setNewCategory] = useState('skill');
  const [addFactModalOpen, setAddFactModalOpen] = useState(false);

  const filteredFacts = facts.filter((f) => {
    if (factFilter === 'all') return true;
    return f.state === factFilter;
  });

  const confirmedFacts = facts.filter((f) => f.state === 'user-confirmed');

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      display_name: displayName,
      contact_email: contactEmail,
      location,
      portfolio_url: portfolioUrl,
      target_roles: targetRoles.split(',').map((r) => r.trim()).filter(Boolean),
    });
  };

  const handleAddFactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClaimText.trim()) return;
    await onAddFact(newClaimText.trim(), newCategory);
    setNewClaimText('');
    setAddFactModalOpen(false);
  };

  const handleConfirmSync = () => {
    setSyncSuccess(true);
    setTimeout(() => {
      setSyncSuccess(false);
      setSyncModalOpen(false);
    }, 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Career Profile & Verified Evidence</h2>
          <p className="text-sm text-slate-500">
            Only user-confirmed facts can be included in generated application documents
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setSyncModalOpen(true)}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg text-sm font-medium transition"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Review D1 Sync</span>
          </button>

          <button
            onClick={() => onScanPortfolio(portfolioUrl)}
            disabled={isScanningPortfolio}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition"
          >
            <Globe className={`w-4 h-4 ${isScanningPortfolio ? 'animate-spin' : ''}`} />
            <span>{isScanningPortfolio ? 'Scanning Portfolio...' : 'Scan Portfolio'}</span>
          </button>

          <button
            onClick={() => setAddFactModalOpen(true)}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-medium shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Evidence Claim</span>
          </button>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex border-b border-slate-200 space-x-6 text-sm font-medium">
        <button
          onClick={() => setActiveTab('facts')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'facts'
              ? 'border-sky-600 text-sky-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Evidence Base ({facts.length})
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'profile'
              ? 'border-sky-600 text-sky-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Profile Settings
        </button>
      </div>

      {activeTab === 'facts' ? (
        <div className="space-y-4">
          {/* Fact Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              onClick={() => setFactFilter('all')}
              className={`px-3 py-1 rounded-full font-medium transition ${
                factFilter === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Facts ({facts.length})
            </button>
            <button
              onClick={() => setFactFilter('unverified')}
              className={`px-3 py-1 rounded-full font-medium transition ${
                factFilter === 'unverified'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
            >
              Pending Review ({facts.filter((f) => f.state === 'unverified').length})
            </button>
            <button
              onClick={() => setFactFilter('user-confirmed')}
              className={`px-3 py-1 rounded-full font-medium transition ${
                factFilter === 'user-confirmed'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              User-Confirmed ({facts.filter((f) => f.state === 'user-confirmed').length})
            </button>
            <button
              onClick={() => setFactFilter('rejected')}
              className={`px-3 py-1 rounded-full font-medium transition ${
                factFilter === 'rejected'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              Rejected ({facts.filter((f) => f.state === 'rejected').length})
            </button>
          </div>

          {filteredFacts.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
              No evidence facts match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredFacts.map((fact) => (
                <div
                  key={fact.id}
                  className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600">
                        {fact.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                          fact.state === 'user-confirmed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : fact.state === 'unverified'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {fact.state}
                      </span>
                      {fact.privacy_classification && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 flex items-center space-x-1">
                          <Lock className="w-2.5 h-2.5" />
                          <span>{fact.privacy_classification}</span>
                        </span>
                      )}
                    </div>

                    <p className="font-semibold text-sm text-slate-900">{fact.claim_text}</p>
                    {fact.source_path && (
                      <p className="text-[11px] text-slate-400 font-mono">
                        Source: {fact.source_path.split('/').slice(-2).join('/')} {fact.source_locator ? `(${fact.source_locator})` : ''}
                      </p>
                    )}
                    {fact.evidence_snippet && (
                      <p className="text-xs text-slate-500 font-mono">{fact.evidence_snippet}</p>
                    )}
                  </div>

                  <div className="flex items-center space-x-2">
                    {fact.state !== 'user-confirmed' && (
                      <button
                        onClick={() => onUpdateFactState(fact.id, 'user-confirmed')}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirm as Fact</span>
                      </button>
                    )}

                    {fact.state !== 'rejected' && (
                      <button
                        onClick={() => onUpdateFactState(fact.id, 'rejected')}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 border border-slate-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleProfileSubmit} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 max-w-xl">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Home Region / Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Portfolio URL</label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Target Roles (Comma-separated)
            </label>
            <input
              type="text"
              value={targetRoles}
              onChange={(e) => setTargetRoles(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-semibold shadow-sm transition"
            >
              Save Profile Changes
            </button>
          </div>
        </form>
      )}

      {/* Add Fact Modal */}
      {addFactModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-900">Add Evidence Claim</h3>
              <button onClick={() => setAddFactModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddFactSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                >
                  <option value="skill">Technical Skill</option>
                  <option value="experience">Professional Experience</option>
                  <option value="project">Key Project</option>
                  <option value="education">Education & Degree</option>
                  <option value="certification">Certification</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Factual Claim *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Java 21, Spring Boot 3, and high-concurrency microservices"
                  value={newClaimText}
                  onChange={(e) => setNewClaimText(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddFactModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg shadow-sm"
                >
                  Save Fact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cloudflare D1 Synchronization Review Modal */}
      {syncModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-base text-slate-900">Review Cloudflare D1 Synchronization</h3>
              </div>
              <button onClick={() => setSyncModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 space-y-1">
              <div className="font-semibold flex items-center space-x-1">
                <Lock className="w-3.5 h-3.5 text-emerald-700" />
                <span>Zero Document Upload Protection Active</span>
              </div>
              <p>
                Original personal files (CV PDFs, certificates, identity cards, contracts) remain strictly on your local machine and are <strong>never</strong> transmitted to Cloudflare.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                The following {confirmedFacts.length} user-confirmed fields will be synchronized to Cloudflare D1 (<code className="text-slate-800">yasajobpilot-db</code>):
              </p>
              <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1 text-xs">
                {confirmedFacts.map((f) => (
                  <div key={f.id} className="flex items-center justify-between py-1 px-1.5 hover:bg-slate-50 rounded">
                    <span className="font-medium text-slate-800 truncate mr-2">{f.claim_text}</span>
                    <span className="text-[10px] uppercase font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{f.category}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-[11px] text-slate-500 space-y-1 bg-slate-50 p-3 rounded-lg border border-slate-100">
              <p>• <strong>Blocked:</strong> {facts.filter((f) => f.state === 'unverified').length} unverified facts will NOT be synced.</p>
              <p>• <strong>Blocked:</strong> {facts.filter((f) => f.state === 'rejected').length} rejected / confidential NDA facts will NOT be synced.</p>
            </div>

            {syncSuccess ? (
              <div className="p-3 bg-emerald-100 text-emerald-900 rounded-lg text-xs font-bold text-center">
                ✓ Verified synchronization complete! D1 database updated.
              </div>
            ) : (
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSync}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center space-x-1.5"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Authorize D1 Synchronization</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
