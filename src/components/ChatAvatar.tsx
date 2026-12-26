import { Users } from 'lucide-react';

interface Props {
  name: string;
  docId?: number | null;
  group?: boolean;
  className?: string;
}

export default function ChatAvatar({ name, docId, group = false, className = 'w-10 h-10 text-xs' }: Props) {
  return (
    <div
      className={`rounded-full flex items-center justify-center shrink-0 font-bold overflow-hidden ${
        group ? 'bg-[#811317] text-white' : 'bg-slate-200 text-slate-700'
      } ${className}`}
    >
      {group ? (
        <Users className="w-4 h-4" />
      ) : docId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/documents/${docId}`}
          alt={name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}
