@browser
Feature: Push and Roll: pull the cart back, so that it stops on the pad
  The pull is the push. Too weak stops short and too strong rolls past. Nothing is lost by
  missing: the cart rolls back by itself, and a ghost marks where it stopped.

  Scenario: A child of 8 misses short, misses long, lands, and the stars show
    Given "Pip", age 8, plays on the tablet
    When "Pip" starts level 1 of Push and Roll on the tablet
    Then the voice on the tablet says "A bigger push goes farther."
    When "Pip" pulls too little for the pad on the tablet
    Then the cart stops short of the pad, and a ghost marks the spot on the tablet
    When "Pip" pulls too much for the pad on the tablet
    Then the cart rolls past the pad, and a ghost marks the spot on the tablet
    When "Pip" pulls just right for the pad on the tablet
    Then the cart stands on the pad on the tablet
    When "Pip" lands the other two pads at once on the tablet
    Then the tablet shows the new badges "First roll" and "Perfect stop"
    When "Pip" taps the tick of Push and Roll on the tablet
    Then level 1 has 3 stars on the tablet's Push and Roll path, and level 2 pulses
    When "Pip" goes back to the hub on the tablet
    Then the tablet's hub shows 3 of 15 stars for Push and Roll
