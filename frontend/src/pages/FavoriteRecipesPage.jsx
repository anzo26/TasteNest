import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import RecipeCard from '../components/RecipeCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function FavoriteRecipesPage() {
  const { user, request } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const current = result?.userId === user?.id && result?.request === request && result?.attempt === attempt
    ? result : null;

  useEffect(() => {
    let active = true;
    request('/recipes/favorites')
      .then(({ recipes }) => {
        if (active) setResult({ userId: user.id, request, attempt, recipes });
      })
      .catch((error) => {
        if (active) setResult({ userId: user.id, request, attempt, error: error.message });
      });
    return () => { active = false; };
  }, [user.id, request, attempt]);

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Vaša zbirka</p>
          <h1>Priljubljeni recepti</h1>
        </div>
      </div>

      {!current && <p className="muted" role="status">Nalaganje priljubljenih receptov …</p>}
      {current?.error && (
        <div>
          <p className="alert" role="alert">Priljubljenih receptov ni bilo mogoče naložiti: {current.error}</p>
          <button type="button" className="button button-secondary" onClick={() => setAttempt((value) => value + 1)}>
            Poskusi znova
          </button>
        </div>
      )}
      {current?.recipes?.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon"><Icon name="pot" size={40} strokeWidth={1.4} /></span>
          <p className="empty-state-title">Še nimate priljubljenih receptov</p>
          <p className="muted">Na podrobnostih objavljenega recepta ga lahko dodate med priljubljene.</p>
        </div>
      )}
      {current?.recipes?.length > 0 && (
        <div className="recipe-grid">
          {current.recipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}
        </div>
      )}
    </section>
  );
}
