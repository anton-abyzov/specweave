import {describe, it, expect} from 'vitest';
import React from 'react';
import {render, screen} from '@testing-library/react';
import GuideCard from '../GuideCard';
import {TUTORIALS, formatDuration, getTutorial, recordedSlug} from '@site/src/data/tutorials';

describe('GuideCard', () => {
  it('shows the recording frame, topic, length, title and chapter count, and links the guide', () => {
    const t = getTutorial('connect-devices')!;
    const {container} = render(<GuideCard tutorial={t} step={2} eyebrow="Next" outcome />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('src', '/video/tutorials/thumbs/connect-devices.jpg');
    expect(img).toHaveAttribute('width', '1280');
    expect(img).toHaveAttribute('height', '720');
    expect(screen.getByText('Persi')).toBeInTheDocument();
    expect(screen.getAllByText(formatDuration(t.durationSeconds), {exact: false}).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(`${t.chapters.length} chapters · ${formatDuration(t.durationSeconds)}`)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/tutorials/connect-devices/');
    expect(screen.getByRole('link')).toHaveTextContent(`Step 2: ${t.title}`);
    expect(screen.getByText('Next')).toBeInTheDocument();
    expect(screen.getByText(t.outcome)).toBeInTheDocument();
  });

  it('uses a recording frame for every published guide, never the title-slide poster', () => {
    for (const t of TUTORIALS) {
      const {container, unmount} = render(<GuideCard tutorial={t} />);
      expect(container.querySelector('img')!.getAttribute('src')).toBe(`/video/tutorials/thumbs/${recordedSlug(t.slug)}.jpg`);
      unmount();
    }
  });
});
