# Which piece of a film each measured dancer is in (measure.py), and how the phrases follow one another in the two dances.
POLKA,LAZGI,ENSEMBLE='b5q7P7Xekj8','qOcnAXgcg4I','NGXwDID0NEI'
FILM=dict(C=POLKA,D=POLKA,E=POLKA,F=POLKA,H=POLKA,A1=LAZGI,L1=LAZGI,L2=LAZGI,N1=ENSEMBLE,N3=ENSEMBLE)
# A phrase: the piece, the beat of the film nearest to this second, how many beats, seen in a mirror or not, and turned by so many degrees from how the camera saw it. Then: rows to a beat.
DANCES={
    'polka':([('E',70.2,8,0,0),('F',85.7,8,0,0),('F',85.7,8,1,0),('H',29.6,4,0,45),('H',29.6,4,1,45),('E',70.2,8,1,0),('C',46.75,4,0,180),('C',46.75,4,1,180),
              ('D',57.2,20,0,0),('F',85.7,8,0,0),('H',29.6,4,0,45),('H',29.6,4,1,45),('D',57.2,20,1,0),('E',70.2,8,0,0),('F',87.1,4,0,0)],8),
    'lazgi':([('A1',221.15,6,0,0),('L1',256.2,6,0,0),('N1',131.45,6,0,-50),('N1',131.45,6,1,-50),('N3',90.3,6,0,-50),('N3',90.3,6,1,-50),
              ('L2',268.2,18,0,0),('N1',131.45,6,0,-50),('N3',90.3,6,1,-50),('A1',220.6,6,1,0)],12),
}
