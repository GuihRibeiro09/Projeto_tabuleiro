import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, type Campaign } from './supabase';

type Image = { id: string; title: string; kind: 'mapa' | 'personagem'; path: string; visible: boolean; url?: string };

export function Gallery({ campaign, gm, active, onChange }: { campaign: Campaign; gm: boolean; active: boolean; onChange: () => void }) {
  const [images, setImages] = useState<Image[]>([]);
  const [zoom, setZoom] = useState<Image | null>(null);
  const [status, setStatus] = useState('');
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);

  async function load() {
    const { data, error } = await supabase.from('images').select('*').eq('campaign_id', campaign.id).order('created_at');
    if (error) return setStatus(error.message);
    const signed = data.length
      ? (await supabase.storage.from('galeria').createSignedUrls(data.map(i => i.path), 3600)).data ?? [] : [];
    const list: Image[] = data.map(i => ({ ...i, url: signed.find(s => s.path === i.path)?.signedUrl ?? undefined }));
    setImages(list);
    setZoom(z => z && (list.find(i => i.id === z.id) ?? null));
  }
  // O aviso não leva dados: cada um recarrega só o que as permissões deixam ver.
  useEffect(() => {
    channel.current = supabase.channel(`galeria-${campaign.id}`).on('broadcast', { event: 'mudou' }, () => load()).subscribe();
    return () => { supabase.removeChannel(channel.current!); };
  }, [campaign.id]);
  useEffect(() => { if (active) load(); }, [active, campaign.id]);
  const changed = () => { channel.current?.send({ type: 'broadcast', event: 'mudou', payload: {} }); load(); onChange(); };

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form), file = f.get('file') as File;
    setStatus('Enviando…');
    const path = `${campaign.id}/${crypto.randomUUID()}.${file.name.split('.').pop()}`;
    const sent = await supabase.storage.from('galeria').upload(path, file);
    if (sent.error) return setStatus(sent.error.message);
    const { error } = await supabase.from('images')
      .insert({ campaign_id: campaign.id, path, title: f.get('title'), kind: f.get('kind') });
    if (error) { await supabase.storage.from('galeria').remove([path]); return setStatus(error.message); }
    form.reset(); setStatus('Imagem enviada. Só você a vê até revelar.'); changed();
  }
  async function toggle(i: Image) {
    const { error } = await supabase.from('images').update({ visible: !i.visible }).eq('id', i.id);
    setStatus(error?.message ?? ''); changed();
  }
  async function remove(i: Image) {
    if (!confirm(`Apagar "${i.title}"?`)) return;
    const file = await supabase.storage.from('galeria').remove([i.path]);
    if (file.error) return setStatus(file.error.message);
    const { error } = await supabase.from('images').delete().eq('id', i.id);
    setStatus(error?.message ?? ''); changed();
  }

  return (
    <section>
      {gm && <form onSubmit={upload} className="stack">
        <input name="title" placeholder="Título" required />
        <select name="kind"><option value="mapa">Mapa</option><option value="personagem">Personagem</option></select>
        <input name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required />
        <button>Enviar imagem</button>
      </form>}
      {status && <p role="status">{status}</p>}
      {(['mapa', 'personagem'] as const).map(kind => <div key={kind}>
        <h2>{kind === 'mapa' ? 'Mapas' : 'Personagens'}</h2>
        <div className="gallery">
          {images.filter(i => i.kind === kind && (gm || i.visible)).map(i => <figure key={i.id}>
            <button className="thumb" onClick={() => setZoom(i)}><img src={i.url} alt={i.title} loading="lazy" /></button>
            <figcaption>{i.title}</figcaption>
            {gm && <div className="row">
              <button onClick={() => toggle(i)}>{i.visible ? 'Ocultar' : 'Revelar'}</button>
              <button onClick={() => remove(i)}>Apagar</button>
            </div>}
          </figure>)}
        </div>
      </div>)}
      {zoom && <div className="zoom" role="dialog" aria-label={zoom.title} onClick={() => setZoom(null)}>
        <img src={zoom.url} alt={zoom.title} /><button>Fechar</button>
      </div>}
    </section>
  );
}
