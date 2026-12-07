import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import Icon from '../components/Icon.jsx';
import RecipeImage from '../components/RecipeImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatQuantity, formatServings, splitSteps } from '../services/format.js';

function FavoriteAction({ recipeId, request }) {
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const revisionRef = useRef(0);
  const current = result?.recipeId === recipeId && result?.request === request ? result : null;

  const load = useCallback(async () => {
    const revision = ++revisionRef.current;
    setResult({ recipeId, request, phase: 'loading' });
    try {
      const { isFavorite } = await request(`/recipes/${recipeId}/favorite`);
      if (revisionRef.current === revision) {
        setResult({ recipeId, request, phase: 'ready', isFavorite });
      }
    } catch (error) {
      if (revisionRef.current === revision) {
        setResult({ recipeId, request, phase: 'error', error: error.message });
      }
    }
  }, [recipeId, request]);

  useEffect(() => {
    const revision = ++revisionRef.current;
    request(`/recipes/${recipeId}/favorite`)
      .then(({ isFavorite }) => {
        if (revisionRef.current === revision) setResult({ recipeId, request, phase: 'ready', isFavorite });
      })
      .catch((error) => {
        if (revisionRef.current === revision) setResult({ recipeId, request, phase: 'error', error: error.message });
      });
    return () => { revisionRef.current += 1; };
  }, [recipeId, request]);

  const toggle = async () => {
    if (pendingRef.current || current?.phase !== 'ready') return;
    pendingRef.current = true;
    setPending(true);
    const revision = ++revisionRef.current;
    const previous = current.isFavorite;
    try {
      await request(`/recipes/${recipeId}/favorite`, { method: previous ? 'DELETE' : 'POST' });
      if (revisionRef.current === revision) {
        setResult({ recipeId, request, phase: 'ready', isFavorite: !previous });
      }
    } catch (error) {
      if (revisionRef.current !== revision) return;
      if (error.status === 0) {
        await load();
      } else if (error.status === 404) {
        setResult({ recipeId, request, phase: 'error', error: 'Recept ni več dostopen. Poskusite znova.' });
      } else {
        setResult({ recipeId, request, phase: 'ready', isFavorite: previous, error: error.message });
      }
    } finally {
      pendingRef.current = false;
      if (revisionRef.current === revision || revisionRef.current === revision + 1) setPending(false);
    }
  };

  if (!current || current.phase === 'loading') {
    return <p className="muted" role="status">Preverjanje priljubljenih …</p>;
  }

  if (current.phase === 'error') {
    return (
      <div className="favorite-action">
        <p className="alert" role="alert">{current.error}</p>
        <button type="button" className="button button-secondary" onClick={load}>Poskusi znova</button>
      </div>
    );
  }

  return (
    <div className="favorite-action">
      <button type="button" className="button button-secondary" aria-pressed={current.isFavorite}
        disabled={pending} onClick={toggle}>
        {pending ? 'Shranjevanje …' : current.isFavorite ? 'Odstrani iz priljubljenih' : 'Dodaj med priljubljene'}
      </button>
      {current.error && <p className="alert" role="alert">{current.error}</p>}
    </div>
  );
}

export default function RecipeDetailPage() {
  const { id } = useParams();
  const { user, request } = useAuth();
  const [result, setResult] = useState(null);
  const currentResult =
    result?.id === id && result?.request === request
      ? result
      : null;

  const recipe = currentResult?.recipe ?? null;
  const error = currentResult?.error ?? null;

  useEffect(() => {
    let active = true;

    request(`/recipes/${id}`)
      .then((res) => {
        if (active) {
          setResult({
            id,
            request,
            recipe: res.recipe,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (active) {
          setResult({
            id,
            request,
            recipe: null,
            error: err,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [id, request]);

  if (error) {
    return (
      <section className="message-page">
        <span className="message-page-icon"><Icon name="plate" size={44} strokeWidth={1.4} /></span>
        <h1>{error.status === 404 ? 'Recept ne obstaja' : 'Napaka'}</h1>
        <p className="muted">{error.status === 404 ? 'Recept je bil morda umaknjen.' : error.message}</p>
        <Link to="/" className="button button-secondary">Nazaj na recepte</Link>
      </section>
    );
  }

  if (!recipe) {
    return (
      <div className="recipe-detail" aria-busy="true">
        <span className="visually-hidden" role="status">Nalaganje …</span>
        <div className="recipe-hero" aria-hidden="true">
          <div className="recipe-image skeleton-media" />
          <div className="recipe-hero-info">
            <div className="skeleton-line wide" />
            <div className="skeleton-line" />
          </div>
        </div>
      </div>
    );
  }

  const isOwner = user?.id === recipe.author.id;
  const steps = splitSteps(recipe.instructions);

  return (
    <article className="recipe-detail">
      <Link to="/" className="back-link"><Icon name="arrowLeft" size={18} /> Vsi recepti</Link>

      <div className="recipe-hero">
        <RecipeImage recipe={recipe} className="recipe-hero-image" eager />

        <div className="recipe-hero-info">
          <span className="tag">{recipe.category.name}</span>
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="recipe-lead">{recipe.description}</p>}
          <p className="recipe-meta recipe-meta-large">
            <Icon name="chef" size={18} />Avtor: {recipe.author.name} · {recipe.prepMinutes} min · {formatServings(recipe.baseServings)}
          </p>

          {recipe.status === 'HIDDEN' && (
            <p className="alert">Recept je umaknjen in ni javno viden.</p>
          )}

          <div className="stats" aria-hidden="true">
            <div className="stat"><Icon name="clock" size={20} /><span>Priprava</span><strong>{recipe.prepMinutes} min</strong></div>
            <div className="stat"><Icon name="users" size={20} /><span>Porcije</span><strong>{recipe.baseServings}</strong></div>
            <div className="stat"><Icon name="leaf" size={20} /><span>Sestavine</span><strong>{recipe.ingredients.length}</strong></div>
          </div>

          {isOwner && (
            <Link className="button button-secondary" to={`/recepti/${recipe.id}/uredi`}>
              <Icon name="edit" size={18} />
              Uredi recept
            </Link>
          )}
          {recipe.status === 'PUBLISHED' && ['USER', 'AUTHOR'].includes(user?.role) && (
            <FavoriteAction key={`${user.id}:${recipe.id}`} recipeId={recipe.id} request={request} />
          )}
        </div>
      </div>

      <div className="recipe-body">
        <section className="panel ingredients-panel">
          <h2>Sestavine</h2>
          <p className="muted panel-note">Za {formatServings(recipe.baseServings)}</p>
          <ul className="ingredient-list">
            {recipe.ingredients.map((line) => (
              <li key={`${line.ingredientId}:${line.unit}`}>
                {formatQuantity(line.quantity)} {line.unit} {line.name}
              </li>
            ))}
          </ul>
        </section>

        <section className="panel steps-panel">
          <h2>Postopek priprave</h2>
          <ol className="steps">
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  );
}
