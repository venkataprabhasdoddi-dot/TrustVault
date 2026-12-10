import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  FileLock2,
  Link2Off,
  Lock,
  Shield,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/UiPrimitives';

export function LandingPage() {
  const { user } = useAuth();

  const features = [
    {
      icon: Lock,
      title: 'Private-by-Default GridFS Storage',
      description:
        'Every file is validated by extension, MIME, and magic bytes, hashed with SHA-256, and stored inside private MongoDB GridFS (trustvault_files) with zero public URLs.'
    },
    {
      icon: ShieldCheck,
      title: 'Server-Side Permission Enforcement',
      description:
        'Every view, download, share, and delete passes through a centralized PermissionService that checks live MongoDB ownership and active share state.'
    },
    {
      icon: Link2Off,
      title: 'Immediate Access Revocation',
      description:
        'Revoking a share updates MongoDB immediately with zero permission caching—blocking all subsequent view, download, and legacy URL requests.'
    },
    {
      icon: Eye,
      title: 'Granular VIEW vs DOWNLOAD Control',
      description:
        'Assign VIEW-only access to let recipients inspect documents in-app while strictly rejecting /download API calls with HTTP 403.'
    },
    {
      icon: Database,
      title: 'Hash-Chained Audit Trail',
      description:
        'Every security action appends an immutable, sequentially numbered SHA-256 hash-chained log entry enabling instant tamper and gap detection.'
    },
    {
      icon: FileLock2,
      title: 'Hardened HTTP-Only Sessions & CSRF',
      description:
        'JWT tokens reside strictly in HttpOnly cookies with server-side session revocation, bcrypt password hashing, rate limiting, and CSRF verification.'
    }
  ];

  const steps = [
    {
      step: '01',
      title: 'Upload Privately',
      desc: 'Upload PDF, DOCX, XLSX, TXT, or image files directly through Express into MongoDB GridFS.'
    },
    {
      step: '02',
      title: 'Grant Explicit Access',
      desc: 'Share with registered users by email and assign either VIEW or DOWNLOAD permission.'
    },
    {
      step: '03',
      title: 'Revoke & Verify Anytime',
      desc: 'Revoke access immediately and verify the cryptographic SHA-256 audit ledger.'
    }
  ];

  return (
    <div className="min-h-screen bg-[#070D1F] text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-[#0B132B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-lg shadow-blue-600/30">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">TrustVault</span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard">
                <Button>
                  Open Vault Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" className="text-slate-200 hover:bg-slate-800 hover:text-white">
                    Login
                  </Button>
                </Link>
                <Link to="/register">
                  <Button>Register</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-[#0B132B] via-[#0B132B] to-[#070D1F] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-sky-300">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              Zero-Trust Document Sharing • MongoDB GridFS • Tamper-Evident Audit
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
              Confidential Document Sharing Without Blind Trust.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-300">
              TrustVault enforces server-side authorization before every single GridFS file stream,
              separates VIEW and DOWNLOAD capabilities, revokes access instantaneously, and records
              every security action in an append-only SHA-256 hash chain.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to={user ? '/dashboard' : '/register'}>
                <Button size="lg">
                  {user ? 'Go to Dashboard' : 'Create Secure Account'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              {!user && (
                <Link to="/login">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-slate-700 bg-slate-900/60 text-white hover:bg-slate-800"
                  >
                    Sign In to Vault
                  </Button>
                </Link>
              )}
            </div>
            <div className="mt-8 flex flex-wrap gap-6 text-xs font-medium text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                No Public Storage URLs
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                HttpOnly Cookie Sessions
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                SHA-256 Chain Verification
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Security Features */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mb-12 max-w-2xl">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">
            Engineered Around Five Mandatory Security Guarantees
          </h2>
          <p className="mt-3 text-slate-400">
            Built from the ground up with layered backend enforcement so UI manipulation or direct
            API requests can never bypass access control.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-xl border border-slate-800 bg-[#0D1733] p-6 shadow-lg"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-blue-600/20 text-sky-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-slate-800/80 bg-[#0B132B] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">How TrustVault Works</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div
                key={s.step}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-6"
              >
                <span className="text-xs font-bold tracking-widest text-sky-400">
                  STEP {s.step}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-400">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800 py-8 text-center text-xs text-slate-500">
        TrustVault Secure Document Sharing System • MongoDB Atlas + GridFS + Express + React
      </footer>
    </div>
  );
}
