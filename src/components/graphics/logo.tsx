import Image from 'next/image';

export function ScribeMark({ className, alt = "Scribe logo" }: { className?: string; alt?: string }) {
  return (
    <Image
      src="/brand/scribe.svg"
      width={64}
      height={64}
      alt={alt}
      className={className}
    />
  );
}

export function ScribeLogo({ className }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2 ${className ?? ""} hover:cursor-pointer`}>
      <ScribeMark className="size-9" alt="" />
      <span className="text-lg font-bold tracking-tight">Scribe</span>
    </span>
  );
}
