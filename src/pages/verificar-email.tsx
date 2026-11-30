import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { MolduraAuth } from '@/components/Auth/MolduraAuth';
import { useAuth } from '@/hooks/useAuth';
import { ROUTES } from '@/utils/constants';
import type { AuthSession } from '@/types';

const DIGITOS = 6;

/** `ana.silva@x.com` → `*****va@x.com`, como no desenho. */
function mascararEmail(email: string): string {
  const [usuario, dominio] = email.split('@');
  return `*****${usuario.slice(-2)}@${dominio}`;
}

/**
 * Confirmação do e-mail depois do cadastro — Figma `1513:4499` (código) e
 * `1513:8045` ("E-mail verificado!"). O e-mail vem do cadastro (`state` da
 * navegação); o código de 6 dígitos chega por e-mail e vale 10 minutos.
 */
export default function VerificarEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const email = (location.state as { email?: string } | null)?.email ?? '';
  const { verifyEmail, startSession, resendCode, homeFor } = useAuth();
  const [digitos, setDigitos] = useState<string[]>(() => Array<string>(DIGITOS).fill(''));
  const [aviso, setAviso] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  // A sessão só começa no "Continuar": até lá a janela segue sendo a do login, como no desenho.
  const [sessao, setSessao] = useState<AuthSession | null>(null);
  const campos = useRef<(HTMLInputElement | null)[]>([]);

  // Sem e-mail no estado (página aberta direto) não há o que confirmar.
  if (!email && !sessao) return <Navigate to={ROUTES.register} replace />;

  if (sessao) {
    return (
      <MolduraAuth ativa={0} simples className="items-center justify-center gap-0 text-center">
        <span className="relative mb-9 flex size-16 items-center justify-center rounded-full bg-orbit-blue/15">
          <span className="flex size-12 items-center justify-center rounded-full bg-orbit-blue/25">
            <span className="flex size-[26px] items-center justify-center rounded-full bg-orbit-action">
              <Check className="size-4 text-white" strokeWidth={3} />
            </span>
          </span>
        </span>
        <h1 className="relative text-headline text-white">E-mail verificado!</h1>
        <p className="relative mt-4 max-w-[572px] text-[20px] font-medium leading-6 text-white">
          Seu endereço de e-mail foi confirmado com sucesso. Sua conta OrbitPlay está pronta para uso.
        </p>
        <button
          type="button"
          onClick={() =>
            void startSession(sessao).then((usuario) => navigate(homeFor(usuario.role), { replace: true }))
          }
          className="relative mt-11 flex h-[58px] w-[423px] max-w-full items-center justify-center rounded-lg bg-orbit-action font-label text-[24px] font-normal text-white shadow-bevel"
        >
          Continuar
        </button>
      </MolduraAuth>
    );
  }

  const codigo = digitos.join('');
  const completo = codigo.length === DIGITOS;

  function digitar(indice: number, valor: string) {
    const so = valor.replace(/\D/g, '');
    if (!so) return;
    const proximo = [...digitos];
    // Vários dígitos de uma vez (colar, autopreenchimento do teclado): distribui a partir do campo atual.
    [...so].slice(0, DIGITOS - indice).forEach((d, i) => (proximo[indice + i] = d));
    setDigitos(proximo);
    campos.current[Math.min(indice + so.length, DIGITOS - 1)]?.focus();
  }

  function teclar(indice: number, evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Backspace') {
      evento.preventDefault();
      const proximo = [...digitos];
      if (proximo[indice]) proximo[indice] = '';
      else if (indice > 0) {
        proximo[indice - 1] = '';
        campos.current[indice - 1]?.focus();
      }
      setDigitos(proximo);
    } else if (evento.key === 'ArrowLeft') campos.current[indice - 1]?.focus();
    else if (evento.key === 'ArrowRight') campos.current[indice + 1]?.focus();
  }

  function colar(indice: number, evento: ClipboardEvent<HTMLInputElement>) {
    evento.preventDefault();
    digitar(indice, evento.clipboardData.getData('text'));
  }

  async function confirmar() {
    if (!completo || enviando) return;
    setEnviando(true);
    setAviso(null);
    try {
      setSessao(await verifyEmail(email, codigo));
    } catch (erro) {
      setAviso({ ok: false, mensagem: (erro as { message?: string }).message ?? 'Não foi possível confirmar o e-mail.' });
    } finally {
      setEnviando(false);
    }
  }

  async function reenviar() {
    setReenviando(true);
    try {
      setDigitos(Array<string>(DIGITOS).fill(''));
      setAviso({ ok: true, mensagem: await resendCode(email) });
      campos.current[0]?.focus();
    } catch (erro) {
      setAviso({ ok: false, mensagem: (erro as { message?: string }).message ?? 'Não foi possível reenviar o código.' });
    } finally {
      setReenviando(false);
    }
  }

  return (
    <MolduraAuth ativa={0} simples className="justify-start gap-0">
      <div className="relative flex items-center gap-6">
        <button
          type="button"
          onClick={() => navigate(ROUTES.register)}
          aria-label="Voltar para o cadastro"
          className="text-orbit-blue-deep hover:opacity-80"
        >
          <ArrowLeft className="size-9" />
        </button>
        <h1 className="text-headline text-white">Verifique seu e-mail</h1>
      </div>

      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void confirmar();
        }}
        className="relative mt-[44px] flex min-h-0 flex-1 flex-col"
        noValidate
      >
        <p className="text-[20px] font-medium leading-6 text-white">
          Enviamos um código de 6 dígitos para {mascararEmail(email)}. Digite o código abaixo para confirmar seu endereço de
          e-mail e concluir o cadastro.
        </p>

        <div className="mt-4 flex gap-3" role="group" aria-label="Código de 6 dígitos">
          {digitos.map((digito, indice) => (
            <input
              key={indice}
              ref={(el) => {
                campos.current[indice] = el;
              }}
              value={digito}
              onChange={(evento) => digitar(indice, evento.target.value)}
              onKeyDown={(evento) => teclar(indice, evento)}
              onPaste={(evento) => colar(indice, evento)}
              onFocus={(evento) => evento.target.select()}
              inputMode="numeric"
              autoComplete={indice === 0 ? 'one-time-code' : 'off'}
              autoFocus={indice === 0}
              maxLength={DIGITOS}
              placeholder="·"
              aria-label={`Dígito ${indice + 1} de ${DIGITOS}`}
              aria-invalid={aviso?.ok === false}
              className="h-[42px] w-[43px] rounded-lg border border-white/60 bg-white text-center font-sans text-[20px] font-semibold text-orbit-bg placeholder:text-orbit-gray focus:border-orbit-blue focus:outline-none focus:ring-2 focus:ring-orbit-blue/60"
            />
          ))}
        </div>

        <p className="mt-4 text-[20px] font-medium leading-6 text-white">O código expira em 10 minutos.</p>

        <p className="mt-4 flex items-center gap-2 text-[16px] text-white">
          Não recebeu o código?
          <button
            type="button"
            onClick={() => void reenviar()}
            disabled={reenviando}
            className="flex items-center gap-1 text-button text-orbit-blue-deep hover:underline disabled:opacity-60"
          >
            {reenviando ? 'Enviando...' : 'Reenviar código'}
            <ArrowRight className="size-5" />
          </button>
        </p>

        {aviso && <Aviso ok={aviso.ok} mensagem={aviso.mensagem} />}

        <button
          type="submit"
          disabled={!completo || enviando}
          className="mt-auto flex h-[58px] w-[423px] max-w-full items-center justify-center self-end rounded-lg bg-orbit-action font-label text-[24px] font-normal text-white shadow-bevel disabled:opacity-60"
        >
          {enviando ? 'Verificando...' : 'Verificar e-mail'}
        </button>
      </form>
    </MolduraAuth>
  );
}

function Aviso({ ok, mensagem }: { ok: boolean; mensagem: string }) {
  return (
    <p
      role={ok ? 'status' : 'alert'}
      className={
        ok
          ? 'mt-4 flex w-fit items-start gap-2 rounded-lg border border-orbit-success/40 bg-orbit-success/10 p-3 text-graphic text-orbit-success'
          : 'mt-4 flex w-fit items-start gap-2 rounded-lg border border-orbit-error/40 bg-orbit-error/10 p-3 text-graphic text-orbit-error-l'
      }
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      {mensagem}
    </p>
  );
}
