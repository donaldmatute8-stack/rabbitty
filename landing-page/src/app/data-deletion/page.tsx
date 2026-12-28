import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, ShieldCheck, Trash2, Mail, Smartphone, MessageCircle } from 'lucide-react';

export const metadata: Metadata = {
  title: { absolute: 'Eliminación de cuenta y datos personales | Rabbitty' },
  description:
    'Cómo solicitar la eliminación permanente de tu cuenta Rabbitty y de tus datos personales, incluyendo WhatsApp. Incluye datos que se eliminan y los que se conservan por obligaciones legales.',
  alternates: { canonical: 'https://www.rabbitty.me/data-deletion' },
  openGraph: {
    title: 'Eliminación de cuenta y datos | Rabbitty',
    description: 'Solicita la eliminación de tu cuenta y datos personales de Rabbitty.',
    url: 'https://www.rabbitty.me/data-deletion',
    type: 'article',
  },
};

const CONTACT = 'privacidad@rabbitty.me';

export default function DataDeletionPage() {
  return (
    <div className="min-h-screen bg-[#07070F] text-white selection:bg-[#E91E63] selection:text-white">
      <div className="pointer-events-none fixed left-1/4 top-0 h-96 w-96 rounded-full bg-[#E91E63]/10 blur-[140px]" />

      <header className="sticky top-0 z-10 border-b border-white/10 bg-black/40 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-4xl items-center justify-between px-6">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-white/60 transition-colors hover:text-white">
            <ArrowLeft size={18} />
            <span>Volver al inicio</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Image src="/icon_ra.png" alt="Rabbitty" width={28} height={28} className="object-contain" />
            <span className="font-black tracking-tight">Rabbitty</span>
            <span className="rounded-full border border-[#E91E63]/30 bg-[#E91E63]/20 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#E91E63]">
              Privacidad
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl px-6 py-14">
        <div className="mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-white/70">
            <ShieldCheck size={14} className="text-[#E91E63]" />
            LFPDPPP · México
          </div>
          <h1 className="mb-3 text-3xl font-black tracking-tight md:text-5xl">
            Eliminación de cuenta y datos personales
          </h1>
          <p className="text-base leading-relaxed text-white/60">
            En Rabbitty puedes eliminar de forma permanente tu cuenta y tus datos personales. Esta página explica
            cómo hacerlo desde la app, cómo solicitarlo por correo y qué información se conserva por obligaciones legales.
          </p>
        </div>

        <section className="mb-8 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <Smartphone size={20} className="text-[#E91E63]" />
            <h2 className="m-0 text-xl font-black">Opción 1 · Desde la app Rabbitty (inmediato)</h2>
          </div>
          <ol className="m-0 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-white/70">
            <li>Abre Rabbitty e inicia sesión con tu cuenta.</li>
            <li>Entra a <strong className="text-white">Perfil → Configuración → Eliminar cuenta permanentemente</strong>.</li>
            <li>Lee el aviso, acepta la confirmación y escribe exactamente <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-rose-300">ELIMINAR</code>.</li>
            <li>La cuenta se cierra, se revocan tus sesiones y se elimina tu información personal de los sistemas activos.</li>
          </ol>
          <p className="m-0 mt-4 text-xs leading-relaxed text-white/50">
            La eliminación es irreversible. Conforme a los Términos y al Reglamento de Bunz, los Bunz no canjeados al
            momento de la baja se ceden a la tesorería del programa. Se conserva una constancia de auditoría de la baja.
          </p>
        </section>

        <section className="mb-8 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <Mail size={20} className="text-[#E91E63]" />
            <h2 className="m-0 text-xl font-black">Opción 2 · Por correo</h2>
          </div>
          <p className="m-0 text-sm leading-relaxed text-white/70">
            Si no puedes entrar a la app, envía un correo desde la dirección registrada a{' '}
            <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('Solicitud de eliminación de cuenta y datos - Rabbitty')}`} className="font-bold text-[#FF8FB8] underline">
              {CONTACT}
            </a>{' '}
            con el asunto <strong className="text-white">“Solicitud de eliminación de cuenta y datos”</strong>. Incluye tu
            nombre, el correo o teléfono registrado y el derecho que deseas ejercer. Podemos pedirte acreditar tu identidad.
            Respondemos en un máximo de 20 días hábiles conforme a la LFPDPPP.
          </p>
        </section>

        <section className="mb-8 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <MessageCircle size={20} className="text-[#25D366]" />
            <h2 className="m-0 text-xl font-black">Datos de WhatsApp (Bunzy)</h2>
          </div>
          <p className="m-0 text-sm leading-relaxed text-white/70">
            Si conversaste con Bunzy por WhatsApp, Rabbitty guarda tu número de WhatsApp, el contenido de los mensajes
            y metadatos de entrega para atender la conversación y mantener el historial del asistente. Puedes solicitar la
            eliminación de esa conversación y del vínculo con tu cuenta por el mismo correo{' '}
            <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('Eliminación de datos de WhatsApp - Rabbitty')}`} className="font-bold text-[#FF8FB8] underline">
              {CONTACT}
            </a>{' '}
            o al eliminar tu cuenta Rabbitty. Meta/WhatsApp conserva su propia información conforme a sus políticas; para
            eliminar tu cuenta de WhatsApp debes hacerlo directamente en WhatsApp.
          </p>
        </section>

        <section className="mb-10 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <Trash2 size={20} className="text-[#E91E63]" />
            <h2 className="m-0 text-xl font-black">Qué eliminamos y qué conservamos</h2>
          </div>
          <ul className="m-0 space-y-2 text-sm leading-relaxed text-white/70">
            <li><strong className="text-white">Eliminamos:</strong> datos de perfil, contacto, preferencias, sesiones activas, historial de chat y datos asociados a tu cuenta que no estén sujetos a conservación legal.</li>
            <li><strong className="text-white">Conservamos temporalmente:</strong> registros fiscales, contables y de auditoría (hasta 5 años cuando aplique), bitácoras de seguridad (hasta 12 meses) y constancias de cierre necesarias para cumplir obligaciones legales o defender reclamaciones.</li>
            <li><strong className="text-white">No vendemos tus datos personales.</strong></li>
          </ul>
        </section>

        <div className="flex flex-wrap gap-3 border-t border-white/10 pt-6 text-xs">
          <Link href="/privacy" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 font-bold text-white/70 hover:text-white">
            Aviso de Privacidad
          </Link>
          <Link href="/privacy#terminos" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 font-bold text-white/70 hover:text-white">
            Términos y Condiciones
          </Link>
          <Link href="/support" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 font-bold text-white/70 hover:text-white">
            Soporte
          </Link>
        </div>
      </main>
    </div>
  );
}
