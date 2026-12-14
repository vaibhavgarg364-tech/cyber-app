import { fireEvent, render, screen } from '@testing-library/react';
import Awareness from '../pages/Awareness';

it('allows a retry for a failed practice image and waits for the reader to continue', () => {
  render(<Awareness />);
  fireEvent.error(screen.getByAltText('Practice image'));
  expect(screen.queryByRole('button', { name: 'REAL' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry image' }));
  fireEvent.load(screen.getByAltText('Practice image'));
  fireEvent.click(screen.getByRole('button', { name: 'REAL' }));
  expect(screen.getByText(/Visual clues alone/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
  expect(screen.getByText('2/4')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'advanced' }));
  expect(screen.getByText('1/4')).toBeInTheDocument();
});
