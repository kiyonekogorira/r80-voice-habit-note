interface R80GuideTextProps {
  guide: string;
  className?: string;
}

/**
 * R80 の2文構成ガイド（「第1文。接続詞、第2文。」）を読みやすく改行表示します。
 * 2文目の先頭接続詞（「なぜなら」「しかし」「だから」等）を強調し、
 * 見るだけで自然に2文・接続詞のリズムで話せるようにします。
 */
export function R80GuideText({ guide, className = '' }: R80GuideTextProps) {
  const cleaned = guide.trim().replace(/^「(.*)」$/, '$1');
  const firstEnd = cleaned.search(/[。！？]/);

  if (firstEnd === -1 || firstEnd >= cleaned.length - 1) {
    return <span className={className}>{guide}</span>;
  }

  const firstSentence = cleaned.slice(0, firstEnd + 1);
  const secondSentence = cleaned.slice(firstEnd + 1).trim();

  if (!secondSentence) {
    return <span className={className}>{guide}</span>;
  }

  // 2文目の先頭にある「、」またはスペースまでの接続詞を強調
  const commaIdx = secondSentence.indexOf('、');
  const hasLeadConnector = commaIdx > 0 && commaIdx <= 12;

  return (
    <span className={className}>
      <span className="block">{firstSentence}</span>
      <span className="block">
        {hasLeadConnector ? (
          <>
            <strong className="font-bold text-[#3D5A58]">
              {secondSentence.slice(0, commaIdx + 1)}
            </strong>
            {secondSentence.slice(commaIdx + 1)}
          </>
        ) : (
          secondSentence
        )}
      </span>
    </span>
  );
}
