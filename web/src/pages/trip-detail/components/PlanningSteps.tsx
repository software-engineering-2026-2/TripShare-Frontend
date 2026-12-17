import { useTripDays } from '../../../resources/api/days/queries';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import { getPlanningProgress, type PlanningProgress } from './planningProgress';
import '../planning-steps.css';

type StepState = 'done' | 'current' | 'upcoming';

interface Step {
  title: string;
  detail: string;
  href: string;
  state: StepState;
  optional?: boolean;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function getSteps(progress?: PlanningProgress): Step[] {
  const stage = progress?.stage;
  const cartCount = progress?.cartCount ?? 0;
  const scheduledCount = progress?.scheduledCount ?? 0;

  return [
    {
      title: 'Escolha as atrações',
      detail:
        cartCount + scheduledCount > 0
          ? `${plural(cartCount + scheduledCount, 'atração escolhida', 'atrações escolhidas')}.`
          : 'Busque lugares do destino e adicione ao carrinho.',
      href: '#trip-explore',
      state: !stage ? 'upcoming' : stage === 'explore' ? 'current' : 'done',
    },
    {
      title: 'Ajuste o carrinho',
      detail:
        cartCount > 0
          ? `${plural(cartCount, 'item aguarda', 'itens aguardam')} o roteiro. Defina dia ou horário, se quiser.`
          : 'Defina dia, duração e horário de cada item.',
      href: '#trip-cart',
      state: stage === 'review' ? 'done' : 'upcoming',
      optional: true,
    },
    {
      title: 'Gere o roteiro',
      detail:
        scheduledCount > 0
          ? `${plural(scheduledCount, 'atividade programada', 'atividades programadas')}.`
          : 'Use o carrinho ou peça um roteiro surpresa.',
      href: '#trip-generate',
      state:
        stage === 'generate'
          ? 'current'
          : stage === 'review'
            ? 'done'
            : 'upcoming',
    },
  ];
}

export default function PlanningSteps({ tripId }: { tripId: string }) {
  const cart = useTripCart(tripId);
  const days = useTripDays(tripId);
  const progress =
    cart.data && days.data
      ? getPlanningProgress(cart.data, days.data.days)
      : undefined;
  const steps = getSteps(progress);

  return (
    <section className="planning-steps" aria-labelledby="planning-steps-title">
      <div className="planning-steps__intro">
        <h3 className="planning-steps__title" id="planning-steps-title">
          Como montar em 3 etapas
        </h3>
        {progress && <NextStep progress={progress} />}
      </div>

      <ol className="planning-steps__list">
        {steps.map((step, index) => (
          <li
            key={step.href}
            className={`planning-steps__step planning-steps__step--${step.state}`}
            aria-current={step.state === 'current' ? 'step' : undefined}
          >
            <a href={step.href}>
              <span className="planning-steps__marker" aria-hidden="true">
                {step.state === 'done' ? '✓' : index + 1}
              </span>
              <span className="planning-steps__text">
                <strong>
                  {step.title}
                  {step.optional && (
                    <span className="planning-steps__tag">Opcional</span>
                  )}
                </strong>
                <span>{step.detail}</span>
                {step.state !== 'upcoming' && (
                  <span className="planning-steps__sr">
                    {step.state === 'done' ? ' Concluída.' : ' Etapa atual.'}
                  </span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

function NextStep({ progress }: { progress: PlanningProgress }) {
  const next =
    progress.stage === 'explore'
      ? {
          text: 'Comece escolhendo o que você quer visitar — ou peça um roteiro surpresa.',
          href: '#trip-explore',
          action: 'Explorar atrações',
        }
      : progress.stage === 'generate'
        ? {
            text: `${plural(progress.cartCount, 'atração espera', 'atrações esperam')} no carrinho. Gere o roteiro para organizá-las entre os dias.`,
            href: '#trip-generate',
            action: 'Ir para Gerar o roteiro',
          }
        : {
            text: 'Tudo no roteiro. Para mudar, escolha mais atrações ou gere de novo.',
            href: '#trip-days-title',
            action: 'Ver roteiro',
          };

  return (
    <div className="planning-steps__next">
      <p>{next.text}</p>
      <a
        className={`form-button ${progress.stage === 'review' ? 'button-secondary' : 'button-primary'}`}
        href={next.href}
      >
        {next.action}
      </a>
    </div>
  );
}
