@browser
Feature: Pattern Path: put the block that belongs into the gap in the road
  The road can only be finished by working out what repeats. A wrong block is heard as the
  road is read aloud and goes back. After a second miss the part that repeats is framed, and
  the right block glows.

  Scenario: A child of 5 plays a turn right, misses once, misses twice, and finishes the level
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts level 1 of Pattern Path on the tablet
    Then the voice on the tablet says "This road makes a pattern. What comes next?"
    When "Comet" drags the right block into the gap on the tablet
    Then the rover drives across and road 2 comes on the tablet
    When "Comet" drags a wrong block into the gap on the tablet
    Then the block goes back to the tray, and nothing glows on the tablet
    When "Comet" drags a wrong block into the gap on the tablet
    Then the part that repeats is framed, and the right block glows on the tablet
    And the voice on the tablet says "Look for the part that comes again."
    When "Comet" drags the right block into the gap on the tablet
    And "Comet" finishes the other four roads on the tablet
    Then the tablet shows the new badges "Pattern finder" of Pattern Path
    When "Comet" taps the tick of Pattern Path on the tablet
    Then level 1 has 2 stars on the tablet's Pattern Path path, and level 2 pulses
